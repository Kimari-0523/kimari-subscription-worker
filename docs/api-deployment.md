# api1、api2、api3 部署

每个实例使用独立的 Worker、域名和 Workers KV。三个配置均关闭 `workers.dev` 生产地址和版本／预览地址，登录入口为 `/kimari`。

| Wrangler 配置 | Worker | 自定义域名 | `CONFIG` 命名空间 |
| --- | --- | --- | --- |
| `wrangler.api1.jsonc` | `kimari-api1` | `api1.kimari.top` | `api1-kimari-config` |
| `wrangler.api2.jsonc` | `kimari-api2` | `api2.kimari.top` | `api2-kimari-config` |
| `wrangler.api3.jsonc` | `kimari-api3` | `api3.kimari.top` | `api3-kimari-config` |

Wrangler 构建时会生成 `.wrangler/kimari-api/worker.js`。生成的 Worker 从 Cloudflare 运行时 Secret 读取 `MANAGEMENT_KEY` 和 `SUBSCRIPTION_KEY`。首次部署前，检查 Wrangler 登录的账号及目标 Worker 上的两个 Secret。仓库根目录的 `wrangler.jsonc` 用于 `clash-kimari`。

## 发布前验证

```sh
node scripts/build.mjs
node --check worker.js
npm test
npx wrangler deploy --dry-run --config wrangler.api1.jsonc
npx wrangler deploy --dry-run --config wrangler.api2.jsonc
npx wrangler deploy --dry-run --config wrangler.api3.jsonc
```

## 逐个发布

1. 检查待发布实例的 Worker 名称、KV 和路由。在控制台手动发布时，先关闭默认生产地址和预览地址，再上传 Worker。
2. 先运行 `npx wrangler deploy --config wrangler.api1.jsonc`。记下版本 ID，检查自定义域名下 `/kimari` 的登录、订阅接口及两个默认地址的关闭状态。
3. 首个实例验证通过后，再分别用 `wrangler.api2.jsonc` 和 `wrangler.api3.jsonc` 发布。若控制台显示脚本级处置，暂停发布并用报告 ID 和版本 ID 向 Cloudflare 核查。

验证时可用文件导入或粘贴的测试数据跑通流程。在线来源应使用有权访问、批准用于订阅的 HTTPS 域名，重定向目标也应符合相同范围。
