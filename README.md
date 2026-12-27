# 我的小屋 · Personal Hub

供单人使用的中文本地工作空间。当前版本使用 Next.js、TypeScript、Tailwind CSS、Lucide、Tiptap、dnd-kit 和 Sharp。SQLite 通过 Node 内置驱动连接，Drizzle 构建列表查询，写入使用参数化 SQL。默认只监听 IPv4 本机回环地址。服务器模式需单独设置 HTTPS 反向代理、域名和初始化码。

## Windows 快速开始

1. 解压整个项目到长期保留的目录，建议使用较短的路径。双击 Start.cmd。
2. 使用 Node.js 24 LTS 和 npm。若电脑缺少合适版本，启动器会询问是否用 WinGet 安装或更新 Node.js LTS。也可以先自行从 [Node.js 官网](https://nodejs.org/) 安装，再重新打开启动器。
3. 首次联网安装依赖并构建。启动成功后在浏览器访问 <http://127.0.0.1:3210>，创建唯一的私人账号和至少 10 位的密码。没有默认密码或找回邮件，请保管好密码。在共享电脑上请留意其他本地用户也可能访问未初始化的页面。
4. 保留终端，按 Ctrl+C 停止。下次双击同一个文件即可。启动器按依赖锁和源码变化决定是否重新安装或构建。端口冲突时不会关闭其他进程。

默认数据位置为 Windows 用户目录下的 %LOCALAPPDATA%\\MyBody\\data，其他系统为项目下的 data。数据由本地系统账户保管，数据库与图片未做磁盘加密。同一个用户下的 Windows 副本共享默认数据目录，避免同时开启多个副本。不要将私人数据放进 public 或提交到版本库。

## 功能

- 首页可拖动卡片、隐藏或恢复组件，在较宽屏幕切换卡片宽度，分设备尺寸保存布局。手机使用底部导航。页面切换、按钮按压、勾选和弹窗带短动画，遵从系统减少动态效果设置。
- 待办可快速录入、筛选、调整优先级。重复任务完成后生成下一次。月历显示选中日的待办、项目截止日、日记和日程。重复日程为整组编辑。
- 网址支持分类、标签、置顶、重复提示和跳转。项目可设进度、地址、代码仓库、关联记录。
- 笔记、日记、项目支持富文本和 Markdown 切换，编辑草稿、插图、Markdown 文本导出和最近 30 次历史标题与正文恢复。图片链接依赖本机服务。上传的插图也会出现在相册中。
- 图片支持 JPG、PNG、WebP，单张最多 15 MB、4800 万像素，支持批量上传、改相册名、缩略图与原图下载。重命名相册可通过编辑单张图片的相册字段完成。
- Ctrl+K 搜索。SQLite FTS5 三元分词，短关键词使用子串匹配。自定义栏目支持自定义文本字段。
- 回收站可恢复或永久删除。请先解除关联再永久删除被引用的记录。设置提供修改密码、手动备份与 JSON 导出。JSON 含私密内容，无图片原件，不能代替完整备份。
- 首页可以直接向 AI 助手提问、停止生成、复制回答。点击展开按钮查看完整会话和历史记录。默认使用本机 Ollama，启动 Ollama 后选择已安装的模型，例如 qwen2.5:14b。
- 点击首页助手的齿轮进入「模型设置」，选择 DeepSeek、OpenAI 或「其他兼容接口」，填写模型 ID 和 API Key 后点击「保存并使用」。自定义接口填写支持流式 Chat Completions 的 HTTPS 基础地址，例如 https://example.com/v1。程序自动追加 /chat/completions，仅允许默认 HTTPS 端口和公网 IPv4。
- 选择云端模型发送消息时，人设和当前对话最近 20 条消息会提交给所选服务商，可能按用量计费。切换服务商时如需隔离历史，请新建对话。助手不会自动读取笔记和日记。
- 界面保存的密钥以明文存放在数据目录的 api-keys.local.json，不随内置备份、导出或 Git 同步。也可以在 .env.local 设置 DEEPSEEK_API_KEY 或 OPENAI_API_KEY，重启后优先使用环境变量。请保管好本地数据目录，切勿分享这些文件。
- 在首页或「系统设置」中点「载入示例」，体验 8 个网址、4 个项目、3 条待办、1 条日程、1 篇笔记和 1 篇日记。「清除示例」保留自己创建的内容、修改过的示例及个人记录仍关联的项目。
- 网址和项目支持切换卡片与列表、分类筛选和标签搜索。分类自动分色。可在「系统设置」切换四种标签样式和动态效果。

暂未实现双重认证、日记二次解锁、自动备份、系统通知、书签导入与网页抓取、周日历、复杂自定义字段、本地与服务器间自动同步。没有采购或独立文件管理。支持 Web App 清单，需要保持服务运行。

## 手机写作和动态首页

打开笔记或日记，点日期或右上方的设置图标可修改分类、项目、心情和标签，切换 Markdown、导出或查看版本。标题栏按回车进入正文。向上滑动浏览长文，在文末点顶部向上箭头回到开头，再点向下箭头返回原位。草稿存储在当前服务的数据库里，退出时点放弃会删除草稿，正式保存请点右上角「保存」。

小屋根据设备时间切换日景、晨昏和夜景。设置中的动态效果开关和系统的「减少动态效果」都能关闭循环动画。

## Ubuntu 服务器

适用于带 systemd 的 Ubuntu，使用独立账号、Node 24 运行时、SQLite 和现有 Nginx。先确认专用子域名解析、80/443 防火墙、TLS 证书和 3210 端口占用情况。不要在公网开放 3210 或 Ollama 端口。服务器与个人电脑的数据目录互相独立，服务器上的 Ollama 也不会自动连接个人电脑。

1. 在可信代码目录内执行 `sudo bash deploy/ubuntu.sh home.example.com`，将示例域名换成真实域名。脚本需要 curl、openssl、xz-utils、iproute2。它会安装到 /opt/mybody，设置 mybody.service 并在 127.0.0.1:3210 启动。再次执行会先构建，再备份已有数据库和图片，切换版本并检查上游服务。
2. 在该子域名专属的 Nginx HTTPS server 块中引入 deploy/nginx-location.conf 的内容，使用对应证书并将 HTTP 跳转到 HTTPS。脚本本身不会修改其他站点、DNS、证书或防火墙。执行 `sudo nginx -t && sudo systemctl reload nginx` 并验证网站和 /api/state。
3. 仅首次在服务器私密终端运行 `sudo grep '^HUB_SETUP_CODE=' /etc/mybody/server.env`，将等号后的初始化码填入 HTTPS 注册页。不要把它发到聊天或提交到 GitHub。创建首个账号后注册关闭。
4. 服务数据保存在 /var/lib/mybody。备份目录是 /var/lib/mybody/backups。请另行保管 /etc/mybody/server.env 和 API 密钥文件。查看运行日志可用 `sudo journalctl -u mybody -n 50`。服务器变量 HUB_ORIGIN 是不带尾斜杠的完整 HTTPS 来源地址。

### 通过宝塔终端或 SSH 发布到现有 Nginx

在 Ubuntu 的项目目录执行 `sudo bash deploy/publish.sh home.example.com`，把示例域名换成目标域名。这个入口包含上面的应用安装步骤。支持系统 Nginx 的 /etc/nginx/conf.d 目录和宝塔 Nginx 的 /www/server/panel/vhost/nginx 目录。脚本使用当前 Nginx 配置中已生效且覆盖目标域名的证书。脚本不会申请证书、修改 DNS、开放防火墙端口或上传本地数据。使用单独的子域名，先确保没有现有业务占用它。

若只看到 Upstream OK，说明应用已启动，仍需验证 HTTPS。脚本遇到已有配置、证书不匹配或自定义代理会停止自动配置。新增配置未通过测试或本机 HTTPS 检查时，脚本会移除自己新增的配置并重载原站点。首次访问前请从自己的设备验证域名指向和证书，初始化码只在自己的终端中查看。

在宝塔终端使用时，脚本会直接管理独立的 Nginx 配置文件和 systemd 服务，不会向面板数据库写入站点记录。若目标域名已有宝塔站点，可在原站点配置 HTTPS、将根路径代理至 `http://127.0.0.1:3210`，保留原 Host 并传递 X-Forwarded-Proto。不要创建重名站点。未配置 GitHub 触发更新，后续部署仍需运行发布命令。

### 已启动应用，但缺少 HTTPS 证书

若使用 Ubuntu 系统 Nginx（即使宝塔没有识别到），并且 mybody.service 已经运行，可执行：

```bash
sudo bash deploy/nginx-https.sh home.example.com
```

此入口不会重新构建或重启应用。它会检查域名和现有 Nginx 配置，在 /etc/nginx/conf.d 创建独立站点，使用 Certbot 的 HTTP-01 webroot 方式申请证书，并配置 HTTPS 反向代理和续签后的 Nginx reload。需先将域名解析至该服务器，并确保公网 TCP 80 和 443 可达。如果 Certbot 提示确认服务条款或提供邮箱，请在自己的终端操作。若申请失败，保留 ACME 验证站点供重试，不通过明文 HTTP 暴露应用。已有同名站点不会被覆盖。

## 备份和恢复

安装目录内执行 npm run backup 或在设置中点击「立即备份」。完整快照在数据目录的 backups 下，包含数据库、账号密码哈希和图片，不含登录会话。请妥善保管并定期复制到另一个安全磁盘。在恢复前停止服务并把原数据目录改名保留。指定新的空路径进行试恢复更稳妥。

PowerShell 示例（将路径换成你的备份目录）

```powershell
$env:HUB_ROOT = "$HOME\\MyBody-Restore-Test"
npm run restore -- "D:\\MyBackups\\快照目录名"
node scripts/launch.mjs
```

恢复命令拒绝覆盖任何现有目录。确认记录和原图可用后再决定是否替换原目录。环境变量仅在当前终端有效。也可在项目根目录的 .env.local 指定长期数据路径，参考 .env.example。不要随意修改路径，否则可能打开一个新的空空间。

## 继续开发

```sh
npm ci
npm run dev
```

关闭开发服务后执行以下命令。测试会创建临时数据库，在 34319 端口启动临时服务，不使用个人账号。

```sh
npm run check
npm run build
npm test
npm start
```

使用 node scripts/launch.mjs 可在其他系统复用安装和构建过程。只在 Windows 上会自动打开浏览器。生产服务和开发服务均使用 3210 端口。提交更新前检查 git diff --cached，绝不要提交 .env.local、数据库、图片、聊天记录、导出文件或备份。
