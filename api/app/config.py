from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Banco
    database_url: str = "postgresql://epi:epi@localhost:5432/epi"

    # Autenticação simples por secret compartilhado (header X-Secret-Code)
    secret_code: str = "TROQUE_ESTE_SEGREDO"

    # Google Sheets
    google_credentials_file: str = "service_account.json"
    spreadsheet_id: str = ""          # ID da planilha (da URL)
    sheet_name: str = "EPI"           # nome da aba
    sheet_header_row: int = 1         # linha do cabeçalho

    # Sincronização
    sync_interval_seconds: int = 120  # 2 min (entre 60 e 300)

    # CORS (origem da extensão é chrome-extension://<id>)
    allowed_origins: str = "*"


settings = Settings()
