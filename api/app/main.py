import logging

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, Depends, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .config import settings
from .models import SessionLocal, Militar, EpiItem, init_db, utcnow
from .schemas import MilitarRead, MilitarUpdate, FormSpec
from .fields_spec import EPI_ITEM_MAP
from .sheets_sync import sync_dirty_rows

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("epi.api")

app = FastAPI(title="CBMMG - API Controle de EPIs", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if settings.allowed_origins == "*" else [settings.allowed_origins],
    allow_methods=["*"], allow_headers=["*"],
)

scheduler = BackgroundScheduler(timezone="America/Sao_Paulo")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def require_secret(x_secret_code: str = Header(default="")):
    if x_secret_code != settings.secret_code:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="secret_code inválido")


@app.on_event("startup")
def on_startup():
    init_db()
    scheduler.add_job(sync_dirty_rows, "interval",
                      seconds=settings.sync_interval_seconds,
                      id="sheets_sync", max_instances=1, coalesce=True)
    scheduler.start()
    logger.info("Scheduler iniciado: sync a cada %ss", settings.sync_interval_seconds)


@app.on_event("shutdown")
def on_shutdown():
    scheduler.shutdown(wait=False)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/form-spec", response_model=FormSpec, dependencies=[Depends(require_secret)])
def form_spec():
    """Especificação dos campos para o front montar o formulário."""
    return FormSpec()


@app.get("/militar/{num_bm}", response_model=MilitarRead,
         dependencies=[Depends(require_secret)])
def get_militar(num_bm: str, db: Session = Depends(get_db)):
    """Popula o formulário. Cria registro vazio se não existir."""
    m = db.query(Militar).filter(Militar.num_bm == num_bm).first()
    if not m:
        m = Militar(num_bm=num_bm, dirty=False)
        db.add(m)
        db.commit()
        db.refresh(m)
    return m


@app.put("/militar/{num_bm}", dependencies=[Depends(require_secret)])
def update_militar(num_bm: str, payload: MilitarUpdate,
                   db: Session = Depends(get_db)):
    """Recebe o envio do formulário (somente editáveis). Valida obrigatórios."""
    faltando = payload.missing_required()
    if faltando:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "Os campos a seguir devem ser preenchidos: "
                               + ", ".join(faltando),
                    "missing_fields": faltando})

    m = db.query(Militar).filter(Militar.num_bm == num_bm).first()
    if not m:
        m = Militar(num_bm=num_bm)
        db.add(m)
        db.flush()

    # Dados gerais (editáveis)
    for f in ("tam_coturno", "tam_luva_salvamento", "tam_luva_incendio",
              "altura_cm", "peito_cm", "cintura_cm", "quadril_cm"):
        setattr(m, f, getattr(payload, f))

    # Itens (upsert por item_key, ignora chaves desconhecidas)
    existentes = {it.item_key: it for it in m.itens}
    for item in payload.itens:
        if item.item_key not in EPI_ITEM_MAP:
            continue
        obj = existentes.get(item.item_key)
        if not obj:
            obj = EpiItem(militar=m, item_key=item.item_key)
            db.add(obj)
        obj.possui = item.possui
        obj.cor = item.cor
        obj.conservacao = item.conservacao

    m.dirty = True
    m.updated_at = utcnow()
    db.commit()
    return {"status": "ok",
            "message": "Dados salvos. Sincronização com a planilha em até "
                       f"{settings.sync_interval_seconds}s.",
            "num_bm": m.num_bm}


@app.post("/sync/force", dependencies=[Depends(require_secret)])
def force_sync():
    return sync_dirty_rows()
