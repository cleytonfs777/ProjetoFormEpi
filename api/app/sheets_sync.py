"""
Sincronização Postgres -> Google Sheets (batch periódico).

Duas abas:
- 'Militar'   : 1 linha por militar (cabeçalho + dados gerais). Chave: num_bm (col A).
- 'EPI_Itens' : 1 linha por item. Chave composta: num_bm + item_key (cols A+B).

Estratégia inalterada: Postgres é a verdade; cada militar dirty sobe no ciclo.
Por ciclo: 2 leituras (mapa de linhas) + até 2 batchUpdate + 2 append -> respeita cota.
"""
from __future__ import annotations

import logging
import threading

from google.oauth2 import service_account
from googleapiclient.discovery import build

from .config import settings
from .models import SessionLocal, Militar, utcnow
from .fields_spec import EPI_ITENS

logger = logging.getLogger("epi.sync")
SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]

SHEET_MILITAR = "Militar"
SHEET_ITENS = "EPI_Itens"

MILITAR_COLS = [
    "num_bm", "posto_grad", "descricao_quadro", "nome_completo",
    "ativo_inativo", "situacao_funcional", "unidade_principal",
    "unidade_lotacao", "tam_coturno", "tam_luva_salvamento",
    "tam_luva_incendio", "altura_cm", "peito_cm", "cintura_cm", "quadril_cm",
]
ITEM_KEYS = [k for k, *_ in EPI_ITENS]
ITEM_COLS = ["num_bm", "item_key", "possui", "cor", "conservacao"]

_lock = threading.Lock()


def _service():
    creds = service_account.Credentials.from_service_account_file(
        settings.google_credentials_file, scopes=SCOPES)
    return build("sheets", "v4", credentials=creds, cache_discovery=False)


def _col_letter(i: int) -> str:
    n, s = i + 1, ""
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def _key_to_row(svc, sheet: str, key_cols: int) -> dict:
    """Mapa chave(es) -> linha. key_cols=1 (num_bm) ou 2 (num_bm|item_key)."""
    rng = f"{sheet}!A:{_col_letter(key_cols - 1)}"
    resp = svc.spreadsheets().values().get(
        spreadsheetId=settings.spreadsheet_id, range=rng).execute()
    values = resp.get("values", [])
    mapping = {}
    for i, row in enumerate(values):
        if i + 1 <= settings.sheet_header_row or not row or not row[0].strip():
            continue
        key = row[0].strip() if key_cols == 1 else (
            row[0].strip(), (row[1].strip() if len(row) > 1 else ""))
        mapping[key] = i + 1
    return mapping


def _militar_row(m: Militar) -> list[str]:
    return [str(getattr(m, c) if getattr(m, c) is not None else "")
            for c in MILITAR_COLS]


def sync_dirty_rows() -> dict:
    if not settings.spreadsheet_id:
        logger.warning("spreadsheet_id não configurado; pulando sync.")
        return {"skipped": "no_spreadsheet_id"}
    if not _lock.acquire(blocking=False):
        return {"skipped": "already_running"}
    try:
        db = SessionLocal()
        try:
            dirty = db.query(Militar).filter(Militar.dirty.is_(True)).all()
            if not dirty:
                return {"militar": 0, "itens": 0}

            svc = _service()
            m_rows = _key_to_row(svc, SHEET_MILITAR, 1)
            i_rows = _key_to_row(svc, SHEET_ITENS, 2)

            m_last = _col_letter(len(MILITAR_COLS) - 1)
            i_last = _col_letter(len(ITEM_COLS) - 1)
            m_upd, m_app, i_upd, i_app = [], [], [], []

            for m in dirty:
                row = _militar_row(m)
                line = m_rows.get(m.num_bm)
                if line:
                    m_upd.append({"range": f"{SHEET_MILITAR}!A{line}:{m_last}{line}",
                                  "values": [row]})
                else:
                    m_app.append(row)

                # itens (garante 1 linha por item_key da spec)
                by_key = {it.item_key: it for it in m.itens}
                for key in ITEM_KEYS:
                    it = by_key.get(key)
                    vals = [m.num_bm, key,
                            it.possui if it else "",
                            it.cor if it else "",
                            it.conservacao if it else ""]
                    line = i_rows.get((m.num_bm, key))
                    if line:
                        i_upd.append({"range": f"{SHEET_ITENS}!A{line}:{i_last}{line}",
                                      "values": [vals]})
                    else:
                        i_app.append(vals)

            vs = svc.spreadsheets().values()
            if m_upd:
                vs.batchUpdate(spreadsheetId=settings.spreadsheet_id,
                               body={"valueInputOption": "RAW", "data": m_upd}).execute()
            if m_app:
                vs.append(spreadsheetId=settings.spreadsheet_id,
                          range=f"{SHEET_MILITAR}!A:{m_last}", valueInputOption="RAW",
                          insertDataOption="INSERT_ROWS", body={"values": m_app}).execute()
            if i_upd:
                vs.batchUpdate(spreadsheetId=settings.spreadsheet_id,
                               body={"valueInputOption": "RAW", "data": i_upd}).execute()
            if i_app:
                vs.append(spreadsheetId=settings.spreadsheet_id,
                          range=f"{SHEET_ITENS}!A:{i_last}", valueInputOption="RAW",
                          insertDataOption="INSERT_ROWS", body={"values": i_app}).execute()

            now = utcnow()
            for m in dirty:
                m.dirty = False
                m.synced_at = now
            db.commit()
            logger.info("Sync OK: %d militares, %d/%d itens",
                        len(dirty), len(i_upd), len(i_app))
            return {"militar": len(dirty),
                    "itens_updated": len(i_upd), "itens_appended": len(i_app)}
        finally:
            db.close()
    finally:
        _lock.release()
