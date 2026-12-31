# SyncBoard 发布包维护说明

- 版本：V1.0001（原始 npm 包版本保持不变）
- 入口：`server.js`
- 前端：`public/index.html`，是单文件内联页面
- 构建：`docker compose up -d --build`
- 验证：打开 `http://localhost:3000`，发送文字并上传文件
- 数据：容器内 `/app/data`，由 `syncboard-data` 命名卷保存
- 约束：修改 `public/` 后必须重新构建镜像；不要把 `data/`、密码、令牌、私有地址和本机路径放入发布包
- 历史：由 `MAX_HISTORY` 控制，默认 10；删除历史时会同步删除对应文件
