# SyncBoard V1.0001

一个跑在 Docker 里的轻量同步板。电脑和手机用浏览器打开同一个地址，就能互传文字、图片和文件，不用安装 App。

## 功能

- 发送文字，支持粘贴截图
- 上传图片和任意文件，单文件最大 200MB
- 图片预览、文件下载、文字复制
- 多设备自动刷新
- 默认保留最新 10 条，超出自动清理旧记录和对应文件
- 数据保存在 Docker 命名卷，重启容器不会丢

## 运行

需要先安装 Docker Desktop，然后在本文件夹执行：

```bash
docker compose up -d --build
```

浏览器打开 `http://localhost:3000`。手机访问时，把 `localhost` 换成运行 Docker 的电脑局域网 IP，例如 `http://192.168.x.x:3000`。

## 停止与数据

```bash
docker compose down
```

数据在 `syncboard-data` 卷中。不要执行 `docker compose down -v`，除非你确定要清空全部数据。

## 文档和截图

- [项目说明](docs/项目说明.md)
- [安装说明](安装说明.md)
- [使用说明](使用说明.md)
- [维护说明](AGENTS.md)
- [截图目录](docs/screenshots/)

## 演示和支持

- B站视频：暂未提供，后续可在这里补上演示视频链接
- [B站个人主页](https://space.bilibili.com/3747583042259679)
- [赞赏我](https://zs.momo9498.date)
- [爱发电](https://ifdian.net/a/momo2333)
- [更多作品](https://gf.momo9498.date)

电脑界面：

![电脑界面](docs/screenshots/desktop.png)

手机界面：

![手机界面](docs/screenshots/mobile.png)

## 安全提醒

本版本没有登录功能，适合自己信任的内网使用。不要直接暴露到公网；如需公网访问，请先加 HTTPS、访问控制或 VPN。

## 版本

发布维护版本：V1.0001。原始 npm 包版本号保持不变。
