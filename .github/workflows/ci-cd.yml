name: Homework CI/CD
on:
  pull_request:
    branches: [ main ]
  push:
    branches: [ main ]
  workflow_dispatch: # 开启 Actions 页面上的 Run workflow 手动入口

permissions:
  contents: read

concurrency:
  group: homework-${{ github.ref }}  #定义并发组的名称，同一个组内同时最多只能有一个工作流运行
  #注意：这里是按照 github.ref 来区分并发组的名称的，所以同一个 feature 的开发，是同一个并发组的
  #例如：创建 PR #128 --> github.ref 是: refs/pull/128/merge; 直接 push 到 main --> github.ref 是: refs/heads/main
  #github.ref 是 GitHub 根据触发事件自动提供的上下文变量，无须你手动声明、赋值或者修改。

  cancel-in-progress: false  #同组的新工作流等待正在执行的工作流结束，等待中的较旧运行可能被更新的运行替代。

  #| 工作流      | 当前状态 |
  #| 第一次 Push | 正在运行 |
  #| 第二次 Push | 被第三次 Push 替换，取消执行 |
  #| 第三次 Push | 等待第一次执行完成 |

jobs:
  build:
    runs-on: ubuntu-24.04
    permissions:
      contents: read

    env:
      IMAGE_TAG: ${{ github.sha }}-${{ github.run_id }}-${{ github.run_attempt }}
      DOCKERHUB_IMAGE: ${{ vars.DOCKERHUB_IMAGE }} # ${{ }} 是 GitHub Actions 的变量引用语法；$DOCKERHUB_IMAGE 和 ${DOCKERHUB_IMAGE} 是 Shell 的变量引用语法
      SITE_KEY: ${{ vars.VITE_TURNSTILE_SITE_KEY }}

    outputs: #output属性特点：允许在同一份YAML的 job 之间传递数据
      tag: ${{ env.IMAGE_TAG }} #把环境变量的属性值 赋值给 output.tag

    steps:
      - name: Checkout #下载已提交的项目代码到Runner的临时服务器
        uses: actions/checkout@v7

      - name: Output the image_tag #输出版本号
        run: echo "tag=$IMAGE_TAG" >> $GITHUB_OUTPUT
        # GITHUB_OUTPUT 是 GitHub Actions Runner 自动提供的环境变量，里面保存着当前 Step 专属的输出文件路径。
        # 把 IMAGE_TAG 变量的值以 tag=值 的格式写入 GitHub Actions 指定的文件中，以便 Runner 将其识别为当前 Step 的输出。

      - name: Build Docker image
        run: |
          if [[ "${GITHUB_REF}" == refs/heads/main ]]; then
            : "${SITE_KEY:?Please set the VITE_TURNSTILE_SITE_KEY environment variable}"
          fi
          docker build --target app -t "${DOCKERHUB_IMAGE}:app-${IMAGE_TAG}" .
          docker build --target admin -t "${DOCKERHUB_IMAGE}:admin-${IMAGE_TAG}" .
          docker build --target nginx --build-arg VITE_TURNSTILE_SITE_KEY="${SITE_KEY}" -t "${DOCKERHUB_IMAGE}:nginx-${IMAGE_TAG}" .

      - name: Initiate the smoke test (Optional)
        run: |
          docker compose --env-file docker/smoke.env up -d --wait --wait-timeout 300 
          curl -fsS http://localhost:18080/ | grep -q 'id="root"'
          curl -fsS http://localhost:18081/ | grep -q 'id="app"'
          curl -sS http://localhost:18080/api/app/user/info | jq -e '.code == 501'
          curl -sS http://localhost:18081/api/admin/auth/me | jq -e '.code == 1001'
        #--env-file docker/somke.env 指定冒烟测试使用的环境变量文件
        #最长等待300秒，如果超时或启动失败，该命令就会返回非零退出码
        #-q 表示静默匹配，只通过退出码表示匹配结果
        #jq 是专门用于处理 JSON数据 的命令行程序；-e 根据表达式结果设置退出码（true:0; false:1）

      - name: Show startup error
        if: failure()
        run: docker compose --env-file docker/smoke.env logs --tail=100 #获取最后100行日志

      - name: Push image to docker hub
        #注意：这个 if 写在 run 之外，是 Github Actions 的语法，而不是 Shell 的语法
        if: github.ref == 'refs/heads/main'
        env:
          DOCKERHUB_TOKEN: ${{ secrets.DOCKERHUB_TOKEN }} #把DOCKERHUB_TOKEN 和 USERNAME写在这里的原因，是它们只在这个 step 中会被使用
          DOCKERHUB_USERNAME: ${{ vars.DOCKERHUB_USERNAME }}
        run: |
          printf '%s' "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USERNAME" --password-stdin
          for image in app admin nginx; do
            docker push "$DOCKERHUB_IMAGE:$image-$IMAGE_TAG"
          done
        # Shell中 for循环 的语法
        #for 变量名 in 实际的值1 值2 值3; do
        #  要执行的命令
        #done

  deploy:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-24.04
    environment: production
    env:
      SSH_USER: ${{ vars.SERVER_USER }}
      SSH_HOST: ${{ vars.SERVER_IP }}
      DOCKERHUB_IMAGE: ${{ vars.DOCKERHUB_IMAGE }}
      IMAGE_TAG: ${{ needs.build.outputs.tag }}
      SSH_KEY: ${{ secrets.SSH_PRIVATE_KEY_HOMEWORK }}
      SSH_HOST_KEY: ${{ secrets.SSH_KNOWN_HOSTS_HOMEWORK }}

    steps:
      - name: Checkout #下载已提交的项目代码到Runner的临时服务器
        uses: actions/checkout@v7

      - name: Set up SSH
        run: |
          install -d -m 700 ~/.ssh
          (umask 077; printf '%s\n' "$SSH_KEY" > ~/.ssh/id_ed25519)
          printf '%s
          \n' "$SSH_HOST_KEY" > ~/.ssh/known_hosts
        # 在 Runner临时服务器上创建 .ssh 文件（如果已经有了且权限相同，则不会覆盖）；ssh 并不是一个初始服务器就存在的文件
        # umask 表示（设置新建文件和目录时）需要屏蔽掉的权限

      - name: Deploy to server
        run: |
          remote="$SSH_USER@$SSH_HOST"
          release="release/$IMAGE_TAG"
          printf 'DOCKERHUB_IMAGE=%s\nIMAGE_TAG=%s\n' "$DOCKERHUB_IMAGE" "$IMAGE_TAG" > images.env
          ssh -o batchmode=yes "$remote" "test -s ~/homework/.env && mkdir -p ~/homework/$release"
          
          scp -B compose.yml images.env "$remote:homework/$release/"
          ssh -o batchmode=yes "$remote" "cd ~/homework/$release && sh -se" << 'REMOTE'
          set -eu
          dc() {
            docker compose --env-file ../../.env --env-file images.env "$@";
          }
          dc config -q
          dc pull
          dc up -d --wait --wait-timeout 300
          ln -sfn "$PWD" ../../current
          dc ps
          REMOTE

        #在 Shell语法中，如果用到了双引号，不是因为它是字符串，而是因为里面一定有需要展开的变量
        #-o 指定 SSH 配置选项; BatchMode=yes 启用批处理模式，禁用交互式提示
        #test是执行判断条件的含义
        #结尾的 REMOTE 是自定义的结束标记，可以换成其他名称，比如 EOF
        #<<'REMOTE'，这是 Shell 中的 Here Document（Here 文档） 语法，它允许你将多行文本作为一条命令的标准输入
        #set -eu 表示在脚本执行过程中，如果遇到任何错误或未定义的变量，都会立即终止脚本的执行
        #dc(){} 定义了一个名为 dc 的函数，该函数接受一个或多个参数，并将它们传递给 docker compose 命令，同时使用 --env-file 参数指定两个环境变量文件
        #$@ 是 Shell 中的特殊参数，代表 调用函数时 传入的所有位置参数，参数指的是：比如 up -d --wait --wait-timeout 300 这就是5个参数，这5个参数要出现在 函数方法体中 $@ 的位置
        #dc 是 自定义函数名称
        #scp = ssh + copy, 它本身就是 ssh的
        #注意：-i 的作用是显式指定身份密钥文件的路径，而非开启私钥认证功能
        #OpenSSH 客户端有默认的身份密钥搜索路径，常见的包括：
        #~/.ssh/id_rsa
        #~/.ssh/id_dsa
        #~/.ssh/id_ecdsa
        #~/.ssh/id_ed25519
        #~/.ssh/id_xmss
        #即使没有指定 -i，SSH 客户端也会尝试使用默认路径下的密钥进行身份认证，还可能尝试 SSH Agent 中的密钥
        #scp -B -i ~/.ssh/id_ed25519 compose.yml images.env "$remote:homework/$release/" 等同于 scp -B compose.yml images.env "$remote:homework/$release/"



