from datetime import datetime, timezone

from sqlalchemy import (String, Integer, Float, Boolean, DateTime,
                        ForeignKey, UniqueConstraint, create_engine)
from sqlalchemy.orm import (DeclarativeBase, Mapped, mapped_column,
                            relationship, sessionmaker)

from .config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Militar(Base):
    """
    Cabeçalho (dados não-editáveis no form) + dados gerais editáveis.
    Chave de negócio: num_bm.
    """
    __tablename__ = "militar"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    num_bm: Mapped[str] = mapped_column(String(20), unique=True, index=True)

    # Não-editáveis (preenchidos a partir da base)
    posto_grad: Mapped[str] = mapped_column(String(10), default="")
    descricao_quadro: Mapped[str] = mapped_column(String(120), default="")
    nome_completo: Mapped[str] = mapped_column(String(160), default="")
    ativo_inativo: Mapped[str] = mapped_column(String(20), default="")
    situacao_funcional: Mapped[str] = mapped_column(String(120), default="")
    unidade_principal: Mapped[str] = mapped_column(String(120), default="")
    unidade_lotacao: Mapped[str] = mapped_column(String(120), default="")

    # Dados gerais (editáveis)
    tam_coturno: Mapped[str] = mapped_column(String(5), default="")
    tam_luva_salvamento: Mapped[str] = mapped_column(String(10), default="")
    tam_luva_incendio: Mapped[str] = mapped_column(String(10), default="")
    altura_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    peito_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    cintura_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    quadril_cm: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Controle de sync
    dirty: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),
                                                 default=utcnow, onupdate=utcnow)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True),
                                                       nullable=True)

    itens: Mapped[list["EpiItem"]] = relationship(
        back_populates="militar", cascade="all, delete-orphan", lazy="selectin")


class EpiItem(Base):
    """
    Tabela filha: um registro por item de EPI do militar.
    item_key identifica o item (ex.: 'multimissao_bota').
    """
    __tablename__ = "militar_epi_item"
    __table_args__ = (UniqueConstraint("militar_id", "item_key",
                                       name="uq_militar_item"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    militar_id: Mapped[int] = mapped_column(ForeignKey("militar.id"), index=True)
    item_key: Mapped[str] = mapped_column(String(50), index=True)

    possui: Mapped[str] = mapped_column(String(15), default="")        # POSSUI / NÃO POSSUI
    cor: Mapped[str] = mapped_column(String(15), default="")           # quando aplicável
    conservacao: Mapped[str] = mapped_column(String(15), default="")   # ÓTIMO/BOM/...

    militar: Mapped["Militar"] = relationship(back_populates="itens")


def init_db() -> None:
    Base.metadata.create_all(engine)
