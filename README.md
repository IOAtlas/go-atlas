# Go Atlas

基于 Next.js 16 + TypeScript + shadcn/ui 的 Go 标准库 API 文档查询站。

Go 文档采集流程参考 [DevDocs](https://github.com/freecodecamp/devdocs) 的 Go scraper，使用 TypeScript/Node 复刻其过滤与索引逻辑：

1. 本地运行 `godoc` 提供原始 HTML 文档。
2. `scripts/sync-go-api.ts` 递归抓取 `/pkg/` 页面，按 DevDocs 的 `go/clean_html`、`go/entries`、`go/attribution` 规则清洗 HTML 并建立符号索引。
3. 生成 `data/go/index.json`、`data/go/pages.json`、`data/go/meta.json`。
4. Next.js 通过 API 与页面展示可搜索、可按包分组筛选的 API 文档。

## 开发

```bash
pnpm install
pnpm dev
# 或使用 Vite+：
vpr dev
```

默认访问 http://localhost:3000 。

## 重新生成 Go API 数据

数据生成依赖本机 `godoc`（与 DevDocs 的 Go scraper 做法一致）：

```bash
# 终端 1：启动本地 godoc
godoc -http=127.0.0.1:6060

# 终端 2：抓取并生成 data/go
pnpm sync:go
```

可选参数：

```bash
pnpm sync:go --base-url http://localhost:6060/pkg/ --out data/go --concurrency 6
```

也支持环境变量：`GODOC_URL`、`GO_API_OUT`、`GO_API_RELEASE`、`GO_API_CONCURRENCY`。

## API

- `GET /api/go/entries?q=&type=&page=&limit=`：搜索/分页查询 API 条目、包分组与统计信息。
- `GET /api/go/page?path=net/http/index`：获取清洗后的 Go 文档页面 HTML（`path` 可带 `#fragment`）。

## 目录结构

- `scripts/sync-go-api.ts`：DevDocs Go 流程的 TypeScript 移植与爬虫。
- `lib/go-docs.ts`：服务端文档数据读取与查询逻辑。
- `components/go-explorer.tsx`：文档浏览主界面。
- `app/api/go/*`：文档查询 Route Handlers。
- `data/go/*`：生成的 Go 文档索引与页面数据。
