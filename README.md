# HomeWork

HomeWork is a monorepo containing the user-facing application, the administration
console, and their shared backend modules.

## Project Structure

```text
homework/
├── ci-cd.yml                   # Link to .github/workflows/ci-cd.yml
├── Dockerfile                  # Build the api, admin, and nginx images
├── compose.yml                 # Run the five production containers
├── docker/                     # Nginx routes and CI smoke-test configuration
├── backend/
│   ├── common/                 # Shared backend utilities
│   ├── model/                  # Entities and enums
│   └── web/
│       ├── web-app/            # User API (default port: 8080)
│       └── web-admin/          # Admin API (default port: 8081)
├── frontend/
│   ├── web-app/                # React user application (default port: 5173)
│   └── web-admin/              # Vue admin console (default port: 5174)
├── package.json                # Cross-project commands
├── pnpm-workspace.yaml         # Frontend workspace configuration
└── backend/pom.xml             # Backend Maven reactor
```

The backend retains its Maven multi-module structure. Both frontend applications
are managed through a single pnpm workspace and one `pnpm-lock.yaml`. Build
outputs, dependency directories, IDE settings, and local environment variables
are excluded from Git.

## Docker Compose 部署

本方案适用于一台 Linux x86_64 服务器。安装 Docker Engine、支持 `up --wait` 和多个 `--env-file` 的 Docker Compose（已用 v2.40 验证），并让部署账号能通过 SSH 登录、运行 `docker info`。编译在 GitHub runner 完成。用户 API 和管理 API 各有独立入口，所以生产服务器运行五个容器。

| 服务 | 职责 |
| --- | --- |
| `nginx` | 一个镜像包含两套前端。服务器的 `127.0.0.1:18080` 提供用户站，`127.0.0.1:18081` 提供管理站，各自的 API 由同一入口转发。 |
| `api` | 用户端 Java 服务，监听容器内 8080，在 MySQL、Redis 就绪后执行 Flyway 迁移。 |
| `admin` | 管理端 Java 服务，监听容器内 8081，在用户 API 健康后启动。 |
| `mysql` | MySQL 8.4，以命名卷保存业务数据。 |
| `redis` | 验证码、限流和临时凭证，以命名卷保存 AOF 数据。 |

**代码入口。** 根目录 [ci-cd.yml](ci-cd.yml) 是指向 [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) 的相对符号链接。GitHub 从后者发现工作流，改其中一处就够了。[Dockerfile](Dockerfile) 构建三个业务镜像，[docker/nginx.conf](docker/nginx.conf) 配置两个站点，[compose.yml](compose.yml) 描述生产服务器的五个服务。MySQL 和 Redis 直接使用官方镜像。

### 第一次准备服务器

1. 在仓库根目录，用自己的 SSH 地址替换下面的 `user@server`。用部署账号执行，只在首次创建环境文件时复制模板。

   ```bash
   ssh user@server 'mkdir -p -m 700 ~/homework'
   ssh user@server 'umask 077; set -C; cat > ~/homework/.env' < .env.example
   ssh -t user@server 'chmod 600 ~/homework/.env && vi ~/homework/.env'
   ```

2. 填好 [.env.example](.env.example) 中的生产配置。MySQL root、业务数据库、Redis 和两把 JWT 密钥分别用 `openssl rand -hex 32` 生成。填入 Turnstile 服务端密钥、腾讯 COS 桶和凭据，以及腾讯 SES 凭据、已验证的发信地址和数字模板 ID。现有应用在启动时会检查 SES 配置。首次需要登录管理后台时，设置 `ADMIN_SUPER_EMAIL` 和 `ADMIN_SUPER_PASSWORD`。账号创建后可清空初始密码，在下一次部署时生效。邀请链接从 `ADMIN_PUBLIC_BASE_URL` 生成，上线时填写完整的管理域名和 `/admin/invitation` 路径。
3. 服务器需要能拉取 Docker Hub 镜像。如果仓库是私有的，以部署账号执行 `docker login -u <DockerHub用户名>`，在提示中输入只读令牌。
4. 在 GitHub 的 **Settings → Secrets and variables → Actions** 配置仓库级名称。

   | 类型 | 名称 | 用途 |
   | --- | --- | --- |
   | Variable | `SERVER_IP`、`SERVER_USER` | SSH 主机和部署账号 |
   | Secret | `SSH_PRIVATE_KEY_HOMEWORK`、`SSH_KNOWN_HOSTS_HOMEWORK` | SSH 私钥及已核验的主机记录 |
   | Variable | `DOCKERHUB_IMAGE`、`DOCKERHUB_USERNAME` | Docker Hub 仓库名（用户名/仓库名，不含标签）和登录账号 |
   | Secret | `DOCKERHUB_TOKEN` | 有镜像推送权限的 Docker Hub 令牌 |
   | Variable | `VITE_TURNSTILE_SITE_KEY` | 与服务器 Turnstile 密钥配对的公开站点密钥 |

### 每次发布

向 `main` 提 PR 会试构建镜像，并在 runner 上用 [docker/smoke.env](docker/smoke.env) 的虚拟配置启动全套服务。CI 会访问两套页面和两个 API，验证服务连接和路由。此最小流水线的门槛是编译、前端类型检查和容器集成检查。已有业务单测可用 `pnpm test` 单独执行。

推送或合并到 `main` 后，runner 重做以上检查，将通过的三个镜像推送到同一个 Docker Hub 仓库，以 api、admin、nginx 区分版本标签，并通过 SCP 把 `compose.yml` 和镜像版本文件 `images.env` 上传到服务器。然后在 SSH 会话里运行：

```bash
docker compose --env-file ../../.env --env-file images.env pull
docker compose --env-file ../../.env --env-file images.env up -d --wait --wait-timeout 300
```

也可以在 **Actions → Build and deploy → Run workflow** 选择 `main` 手动发布。服务器上只需要环境文件和发布清单：

```text
~/homework/
├── .env                              # 首次由部署者配置
├── releases/<版本>/                  # runner 上传到这里
│   ├── compose.yml
│   └── images.env                    # 镜像名和提交版本
└── current -> releases/<健康版本>/   # 成功后更新
```

Compose 项目名固定为 `homework`，各版本共用同一组数据库、Redis 和管理端导入文件卷。对于已有生产数据，先备份并试恢复到独立的 MySQL 实例，核对 Flyway 历史和记录数再切流量。首次启动空卷只会创建结构和迁移中定义的数据。请保留命名卷，`docker compose down -v` 会删除数据。应用回退要选与当前数据库结构兼容的版本。在对应历史目录运行上面的两条命令并验证后，更新 `current`。Compose 更新失败时查看失败版本的日志，部分容器可能已经切换，`current` 只记录最近一次成功发布。

### 访问与检查

先在自己的电脑上运行下面的命令，保持 SSH 会话打开。在浏览器打开 `http://localhost:18080`（用户端）和 `http://localhost:18081`（管理端）。

```bash
ssh -N -L 18080:127.0.0.1:18080 -L 18081:127.0.0.1:18081 user@server
```

公开上线时，如果用云 HTTPS 负载均衡，将服务器的 `WEB_BIND_ADDRESS` 设为内网 IP，把两个域名分别转发到内网的 18080 和 18081，并只允许负载均衡器访问这两个端口。如果用已有同机 HTTPS 入口，保留默认的回环地址，把用户域名的所有路径转给 `127.0.0.1:18080`，管理域名的所有路径转给 `127.0.0.1:18081`。保留原始 Host 并设置 `X-Forwarded-Proto: https`。如果沿用旧宿主机 Nginx，每个域名的 `server` 保留证书，在 `location /` 中使用对应端口的 `proxy_pass`，移除该域名旧的静态目录和直接转发旧 Java 端口的 location。先 `nginx -t` 再 reload。未配置域名证书时可先通过 SSH 隧道验收。Turnstile 的允许域名需包含真实访问域名。

在服务器检查当前版本：

```bash
cd ~/homework/current
docker compose --env-file ../../.env --env-file images.env ps
docker compose --env-file ../../.env --env-file images.env logs --tail=80 api admin
```

## Requirements

- JDK 21
- Maven 3.9+
- Node.js 20
- pnpm 10

## Install Frontend Dependencies

```bash
pnpm install
```

Create local configuration files from the provided examples. Store real secrets
only in the ignored local files:

```bash
cp frontend/web-app/.env.example frontend/web-app/.env.local
cp frontend/web-admin/.env.example frontend/web-admin/.env.local
```

## Common Commands

```bash
# Start both frontend applications
pnpm dev

# Start the user application or admin console separately
pnpm dev:web
pnpm dev:admin

# Frontend checks
pnpm lint
pnpm typecheck
pnpm test:frontend
pnpm build:frontend

# Backend checks
pnpm test:backend
pnpm build:backend

# Run all tests or build the entire project
pnpm test
pnpm build
```

Before starting the backend locally, prepare the appropriate
`application-local.yml` files and required external services. After the initial
build, run the applications separately:

```bash
mvn -f backend/pom.xml install -DskipTests
mvn -f backend/web/web-app/pom.xml spring-boot:run
mvn -f backend/web/web-admin/pom.xml spring-boot:run
```

For detailed frontend configuration and testing instructions, see
[`frontend/web-app/README.md`](frontend/web-app/README.md) and
[`frontend/web-admin/README.md`](frontend/web-admin/README.md).
