# Sistema EPI CBMMG

`Formulário (extensão Chrome) ⟷ API + Postgres ⟷ Google Sheets`

## Arquitetura e decisões

- **Postgres é a fonte da verdade.** O formulário sempre lê/escreve no banco — rápido e sem limite de cota.
- **Google Sheets é um espelho.** Cada escrita marca a linha como `dirty`. Um worker periódico (APScheduler) sincroniza em lote.
- **Anti rate-limit:** independentemente de quantos usuários editem, o Sheets recebe no máximo **1 leitura + 1 escrita por ciclo** (`SYNC_INTERVAL_SECONDS`, padrão 120s), via `values.batchUpdate`/`append`.
- **Validação dupla:** no `content.js` (UX imediata) e na API (`schemas.py`, segurança). Campo obrigatório em branco → HTTP 422 com a mensagem "Os campos a seguir devem ser preenchidos: ...".
- **Auth:** header `X-Secret-Code` em todas as rotas de dados.

## Estrutura

```
epi-system/
├── api/
│   ├── app/
│   │   ├── config.py        # settings (.env)
│   │   ├── models.py        # ORM + flag dirty
│   │   ├── schemas.py       # validação de obrigatórios
│   │   ├── sheets_sync.py   # batch sync periódico
│   │   └── main.py          # FastAPI + scheduler
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── extension/               # extensão Chrome MV3
│   ├── manifest.json
│   ├── content.js / content.css
│   └── popup.html / popup.js
└── docker-compose.yml
```

## Subir a API

1. Crie uma **Service Account** no Google Cloud, ative a **Google Sheets API**, baixe o JSON como `api/service_account.json`.
2. Compartilhe a planilha com o e-mail da service account (permissão de Editor).
3. Garanta a aba (ex. `EPI`) com cabeçalho na linha 1, **1ª coluna = matrícula**, na mesma ordem de `COLUMN_ORDER` em `sheets_sync.py`.
4. `cp api/.env.example api/.env` e preencha `SECRET_CODE` e `SPREADSHEET_ID`.
5. `docker compose up --build`
6. Teste: `GET http://localhost:8000/health`. Docs em `/docs`.

## Carregar a extensão

1. `chrome://extensions` → Modo desenvolvedor → "Carregar sem compactação" → pasta `extension/`.
2. Ajuste `host_permissions` (URL da API) e `matches` (domínio do site) no `manifest.json`.
3. No popup, configure **URL da API** e **secret code**.
4. Ao abrir o site, o formulário flutuante aparece; informe a matrícula → Carregar → editar → Enviar.

## Endpoints

| Método | Rota | Função |
|---|---|---|
| GET | `/militar/{num_bm}` | Popula o formulário (cria vazio se não existe) |
| PUT | `/militar/{num_bm}` | Salva editáveis; valida obrigatórios; marca `dirty` |
| GET | `/form-spec` | Especificação dos campos para o front |
| POST | `/sync/force` | Sincroniza com o Sheets agora |
| GET | `/health` | Status |

## Adaptar campos

Mude em três lugares mantendo as chaves iguais: `models.MilitarEPI`, `schemas` (`REQUIRED_FIELDS`/`FIELD_LABELS`), `sheets_sync.COLUMN_ORDER` e `FIELDS` no `content.js`.

## Produção

- Postgres gerenciado; HTTPS na API (a extensão exige); trocar `SECRET_CODE`.
- Considerar token por usuário/JWT se precisar auditar quem editou.
- Backup do Postgres (a planilha não é a fonte da verdade).
