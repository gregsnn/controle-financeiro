# Publicar na Oracle Cloud (grátis, São Paulo)

Uma VM grátis roda tudo: **Caddy** (HTTPS automático) → **app** (API + telas) → **Postgres**.
Só as portas 80 e 443 ficam abertas; o banco nunca sai da VM. Um backup do banco por dia
fica em `deploy/backups/` (e, se configurado, uma cópia fora da VM).

## 1. Conta Oracle (uma vez)

1. Crie a conta em oracle.com/cloud/free. Na tela de região, escolha **Brazil East (São Paulo)**:
   ela vira a "região principal" e não dá para trocar depois. Os recursos grátis só existem nela.
2. A Oracle pede cartão só para conferir identidade; o plano grátis não cobra.
3. Depois de criada, em **Billing → Upgrade and Manage Payment**, passe para **Pay As You Go**.
   Continua sem custo dentro dos limites grátis, e a Oracle deixa de recolher VMs ociosas
   (um app pessoal fica parado quase o dia todo).
4. Crie um alerta de orçamento de **US$ 1** em **Billing → Budgets**: se algo sair do grátis,
   chega um e-mail.

## 2. Subdomínio grátis

1. Entre em duckdns.org (com GitHub ou Google) e crie um nome, por exemplo `meucontrole`.
   O endereço fica `meucontrole.duckdns.org`.
2. Depois do passo 3, coloque ali o IP público da VM.

## 3. VM

1. **Compute → Instances → Create instance**:
   - Imagem: **Canonical Ubuntu 24.04** (aarch64).
   - Shape: **Ampere → VM.Standard.A1.Flex**, 2 OCPU e 12 GB (o limite grátis).
   - Disco: 50 GB (o grátis vai até 200 GB no total).
   - Baixe a chave SSH que a tela oferece.
2. **Networking → Virtual Cloud Networks → a rede da VM → Security Lists → Default**:
   adicione regras de entrada TCP 80 e TCP 443 de `0.0.0.0/0`.
3. Entre na VM (`ssh -i chave.key ubuntu@IP`) e rode:

```sh
# Libera 80/443 no firewall da própria VM (a imagem da Oracle bloqueia por padrão).
sudo iptables -I INPUT 6 -p tcp -m multiport --dports 80,443 -j ACCEPT
sudo netfilter-persistent save

# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

# Atualizações de segurança automáticas
sudo apt-get install -y unattended-upgrades

# App
git clone https://github.com/gregsnn/controle-financeiro.git
cd controle-financeiro/deploy
cp .env.example .env
nano .env   # DOMAIN, DB_PASSWORD (openssl rand -base64 32), ALLOWED_EMAILS
docker compose up -d --build
```

4. Em 1 ou 2 minutos, `https://SEU-NOME.duckdns.org` abre a tela de entrar.

## Atualizar para a versão nova

```sh
cd ~/controle-financeiro && git pull && cd deploy && docker compose up -d --build
```

As migrações do banco rodam sozinhas quando o app sobe.

## Backup

- Um por dia, às 3h (Brasília), em `deploy/backups/`, guardando 14 dias.
- Fazer um agora: `docker compose exec backup sh /backup.sh`.
- Restaurar um arquivo (apaga o banco atual):

```sh
docker compose stop app
gunzip -c backups/ARQUIVO.sql.gz | docker compose exec -T db sh -c \
  'psql -U cf -d postgres -c "drop database cf with (force)" -c "create database cf owner cf" && psql -U cf -d cf -v ON_ERROR_STOP=1'
docker compose start app
```

- **Cópia fora da VM (recomendado):** no Object Storage da Oracle (20 GB grátis), crie um bucket
  `cf-backups` e uma "Customer Secret Key" no seu usuário. Crie `deploy/rclone/rclone.conf`:

```ini
[oci]
type = s3
provider = Other
access_key_id = SUA_ACCESS_KEY
secret_access_key = SUA_SECRET_KEY
endpoint = https://SEU_NAMESPACE.compat.objectstorage.sa-saopaulo-1.oraclecloud.com
region = sa-saopaulo-1
```

e no `.env` ponha `BACKUP_RCLONE_REMOTE=oci:cf-backups`; depois `docker compose up -d backup`.

## Se algo der errado

- Ver o que está rodando: `docker compose ps`.
- Logs do app (uma linha JSON por requisição, sem senhas nem dados): `docker compose logs -f app`.
- O app, o banco e o Caddy voltam sozinhos se caírem ou se a VM reiniciar.
