#syntax=docker/dockerfile:1
#选择dockerfile v1语法

FROM maven:3.9-eclipse-temurin-21 AS backend-build
#FROM 是指定基础镜像的来源：maven + JDK21
#AS 不是别名的意思，是指定当前这个构建阶段的名称
#注意：AS指的不是 基础镜像的版本，是当前这个构建阶段的结果，即阶段性镜像（一个包含文件系统构建结果和镜像配置的中间状态）

WORKDIR /src
#当前构建阶段的默认工作目录，即，文件系统被构建到当前阶段性镜像的 /src目录下

COPY backend/ backend/
#左边的 backend 不是你Macbook上的 /backend，而是已经被下载到 Runner运行的临时服务器的 homework/backend目录下
#右边的 /src/backend/ 是阶段性镜像中的目录，不是 Runner临时服务器上的目录
#记住一个规则：
#左边的相对路径以 Build Context 为基准
#右边的相对路径以 WORKDIR 为基准

RUN --mount=type=cache,target=/root/.m2 mvn -B -f backend/pom.xml package
#这是在执行 编译+测试+打包 的过程，这一步从ci.yml转移到了Dockerfile中
#--mount=type=cache	使用 BuildKit 的构建缓存 (主要用来存 Maven 下载的依赖)
#将缓存挂载到 Maven 的本地仓库目录(/root/.m2)，作为缓存，以后每次执行 编译+测试+打包 就不必反复下载了
#-B 表示批量，-f backend/pom.xml 表示到哪去执行 编译+测试+打包

FROM eclipse-temurin:21-jre-jammy AS java-runtime
#这是在执行第二个构建阶段，所需要的基础镜像是 Java运行程序
#它和构建阶段1的区别是：1的目的是生成jar包，2的目的是让java代码运行，将来就是把这个能运行的java代码做成镜像发送到 Docker Hub 的
RUN apt-get update && apt-get install -y --no-install-recommends curl fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
#这一段是在安装一些附加程序, 包括健康检查用的 curl 和可供 Java 渲染文字的字体, 它们也是运行环境的一部分

RUN install -d -o 10001 -g 10001 /tmp/homework-imports
#在 镜像的文件系统 创建一个新目录 /tmp/homework-imports
# 把这个目录的所有权给到 10001用户 和 10001用户群组

WORKDIR /app
USER 10001:10001
#第二个构建阶段，文件系统和镜像配置被构建到镜像的 /app目录下
#USER用于指定当前构建阶段，如果执行RUN指令，执行者的默认身份；
#将来使用这个镜像启动容器时，默认使用 UID 10001 和 GID 10001 来运行容器进程。

ENTRYPOINT ["java", "-jar", "/app/service.jar"]
#未来继承这个阶段性镜像的镜像，启动容器时的入口指令

FROM java-runtime AS app
# java-runtime当作一个基础镜像，它实际上是一个阶段性镜像
COPY --from=backend-build /src/backend/web/web-app/target/web-app-*.jar /app/service.jar
#在 java-runtime之上，把第一阶段构建的阶段性镜像中的两个 jar包，分别放到各自镜像（要build的就是这个 api镜像）的文件系统的 /app目录下
#此时的 api 既是阶段性镜像，也是最终镜像，因为要 build的就是它

FROM java-runtime AS admin
COPY --from=backend-build /src/backend/web/web-admin/target/web-admin-*.jar /app/service.jar
#注意：此service.jar 在 admin镜像里，因此不会和 api镜像里的 service.jar重复命名
#之所以要这样写，是为了不重复写两次 eclipse-temurin:21-jre-jammy的阶段性构建

FROM node:22-bookworm-slim AS frontend-build
#这是前端程序的编译、依赖和包管理器版本安装和打包阶段
#前端的构建产物通常不是一个单独的文件，而是一组静态资源文件

WORKDIR /src
#所构建的阶段性镜像，放在/src目录下

#前端的编译、打包和后端稍有不同，是分批次拷贝的
#为什么不一开始就复制所有源代码？
#这是为了利用 Docker Build Cache（Docker 构建缓存）。
#假如每一次修改 React 组件，都要重新安装所有 npm 依赖，那么构建效率就会非常低。
#目前的设计是先复制依赖配置文件、安装依赖，最后再复制业务源代码。
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY frontend/web-app/package.json frontend/web-app/package.json
COPY frontend/web-admin/package.json frontend/web-admin/package.json
#将两个子项目各自的依赖配置文件也复制进来

RUN npm install -g "$(node -p 'require("./package.json").packageManager')" \
    && pnpm install --frozen-lockfile
# 还要再安装一下 pnpm（包管理器），再通过 pnpm 安装项目所需要的依赖
# pnpm 不负责前端代码的编译，编译依靠的是Typescript和vite

COPY frontend/ frontend/
#依赖配置文件复制了，pnpm和依赖也安装完了，接下来就把前端代码拷贝过来（包含web-app和web-admin）

ARG VITE_TURNSTILE_SITE_KEY
#ARG 指令是在 镜像构建阶段，可以被引用的变量
#Vite 在构建前端时，会读取以 VITE_ 开头的环境变量，在编译阶段，会把参数传入前端代码中，一起打包成dist目录（web-app和web-admin 各一个 dist）

RUN pnpm run build:frontend
#前端代码构建完成（阶段性镜像）
#前端代码打包阶段，目录中是包含frontend/src 和 frontend/dist的
#但是下面最终前端镜像，只需要 dist目录

FROM nginx:stable-alpine AS nginx
#前端代码的最终镜像阶段，需要把前端阶段性镜像 和 nginx基础镜像做一个结合

#WORKDIR 并不是一个必须要写的属性，如果当前阶段性镜像的构建，不需要使用到 默认目录，就不用写。例如下面的COPY，用的都是绝对路径。

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
#从 Runner临时服务器的 docker目录拷贝到 镜像的文件系统中

COPY --from=frontend-build /src/frontend/web-app/dist/ /srv/app/
COPY --from=frontend-build /src/frontend/web-admin/dist/ /srv/admin/
#从 frontend-build 这个阶段性镜像的 dist目录，把内容拷贝到 nginx镜像的 app目录中
#写法：如果两端的末尾都是目录，而非目录中的文件，那么可以省略各自末尾的 /，但是规范的写法还是都要加上 /
#但是如果两边都是文件，比如左边是 homework.jar，右边是/app/service.jar/ 和 /app/service.jar，结果是完全不同的：一个是在service.jar目录下复制进去，一个则是重命名



