# Vercel Ferry

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2F<your-username>%2Fvercel-ferry)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

一个部署在 **Vercel Edge Network** 上的轻量级 API 反向代理，用于解决中国大陆无法直接访问海外 AI API 的问题。

当前支持 **xAI (Grok)** 与 **OpenAI**，采用透传模式——服务端不存储用户的 API Key。

---

## 目录

- [快速开始](#快速开始)
- [路由规则](#路由规则)
- [API 使用指南](#api-使用指南)
  - [xAI Grok](#xai-grok)
  - [OpenAI](#openai)
- [SDK 集成](#sdk-集成)
- [项目结构](#项目结构)
- [架构说明](#架构说明)
- [扩展支持](#扩展支持)

---

## 快速开始

### 一键部署

点击上方 Deploy 按钮，将本仓库 fork 到你的 GitHub 账号下，Vercel 会自动完成部署。

### 手动部署

```bash
# 安装 Vercel CLI
npm install -g vercel

# 部署到生产环境
cd vercel-ferry
vercel --prod
```

部署成功后，你将获得一个形如 `https://<project-name>.vercel.app` 的域名。下文以 `$HOST` 代指。

**前置要求**：一个 [Vercel](https://vercel.com) 账号。免费套餐即可满足个人日常使用。

---

## 路由规则

| 路径前缀 | 上游目标 | 认证方式 |
|----------|----------|----------|
| `/v1/*` | xAI (Grok) — 默认路由 | `Authorization: Bearer $XAI_API_KEY` |
| `/xai/v1/*` | xAI (Grok) | `Authorization: Bearer $XAI_API_KEY` |
| `/openai/v1/*` | OpenAI | `Authorization: Bearer $OPENAI_API_KEY` |

**使用方式**：将原本请求 `https://api.x.ai/v1/...` 或 `https://api.openai.com/v1/...` 中的域名替换为 `$HOST`，并按上表添加对应的路径前缀。

示例转化：

```
https://api.x.ai/v1/chat/completions
  → https://$HOST/v1/chat/completions

https://api.openai.com/v1/images/generations
  → https://$HOST/openai/v1/images/generations
```

---

## API 使用指南

### xAI Grok

xAI 的 API 完全兼容 OpenAI 接口格式。以下示例涵盖 Grok 当前支持的全部端点。

#### Chat Completions

```bash
curl https://$HOST/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-3-latest",
    "messages": [
      {"role": "system", "content": "You are a helpful assistant."},
      {"role": "user", "content": "Hello!"}
    ]
  }'
```

#### 图片生成

```bash
curl -X POST https://$HOST/v1/images/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-image-quality",
    "prompt": "A collage of London landmarks in a stenciled street-art style"
  }'
```

#### 图片编辑（单图）

```bash
curl -X POST https://$HOST/v1/images/edits \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-image-quality",
    "prompt": "Render this as a pencil sketch with detailed shading",
    "image": {
      "url": "https://docs.x.ai/assets/api-examples/images/style-realistic.png",
      "type": "image_url"
    }
  }'
```

#### 图片编辑（多图融合）

```bash
curl -X POST https://$HOST/v1/images/edits \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-image-quality",
    "prompt": "Show all subjects sitting together on the grass in a sunny park. Casual relaxed mood, natural daylight, warm tones.",
    "images": [
      { "type": "image_url", "url": "https://docs.x.ai/assets/api-examples/images/image-merge/woman.jpg" },
      { "type": "image_url", "url": "https://docs.x.ai/assets/api-examples/images/image-merge/man.jpg" }
    ],
    "aspect_ratio": "3:2"
  }'
```

#### 视频生成（文生视频）

```bash
# Step 1: 提交生成请求，获取 request_id
REQUEST_ID=$(curl -s -X POST https://$HOST/v1/videos/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-video",
    "prompt": "A glowing crystal-powered rocket launching from the red dunes of Mars, ancient alien ruins lighting up in the background",
    "duration": 10,
    "aspect_ratio": "16:9",
    "resolution": "720p"
  }' | jq -r '.request_id')

# Step 2: 轮询生成结果
while true; do
  RESULT=$(curl -s https://$HOST/v1/videos/$REQUEST_ID \
    -H "Authorization: Bearer $XAI_API_KEY")
  STATUS=$(echo "$RESULT" | jq -r '.status')
  case "$STATUS" in
    "done")    echo "Video URL: $(echo "$RESULT" | jq -r '.video.url')"; break ;;
    "failed"|"expired") echo "Request $STATUS"; echo "$RESULT" | jq .; break ;;
  esac
  sleep 5
done
```

#### 视频生成（图生视频）

```bash
REQUEST_ID=$(curl -s -X POST https://$HOST/v1/videos/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-video-1.5",
    "prompt": "Generate a slow and serene time-lapse",
    "image": {"url": "https://docs.x.ai/assets/api-examples/video/milkyway-still.png"},
    "duration": 12
  }' | jq -r '.request_id')

# 轮询逻辑同上
```

#### 视频扩展

```bash
REQUEST_ID=$(curl -s -X POST https://$HOST/v1/videos/extensions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-video",
    "prompt": "The shot pans to an over the shoulder perspective. Calm controlled scene.",
    "duration": 10,
    "video": {"url": "<VIDEO_URL>"}
  }' | jq -r '.request_id')

# 轮询逻辑同上
```

---

### OpenAI

#### Chat Completions

```bash
curl https://$HOST/openai/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -d '{
    "model": "gpt-4o",
    "messages": [
      {"role": "system", "content": "You are a helpful assistant."},
      {"role": "user", "content": "Hello!"}
    ]
  }'
```

#### 图片生成

```bash
curl -X POST https://$HOST/openai/v1/images/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -d '{
    "model": "gpt-image-1.5",
    "prompt": "A cute baby sea otter",
    "n": 1,
    "size": "1024x1024"
  }'
```

---

## SDK 集成

### Python (openai 库)

```python
from openai import OpenAI

# 调用 xAI Grok
client = OpenAI(
    api_key="xai-<your-api-key>",
    base_url="https://$HOST/v1",
)

response = client.chat.completions.create(
    model="grok-3-latest",
    messages=[{"role": "user", "content": "Hello!"}],
)
```

```python
# 调用 OpenAI
client = OpenAI(
    api_key="sk-<your-api-key>",
    base_url="https://$HOST/openai/v1",
)
```

### Node.js (openai 库)

```javascript
import OpenAI from 'openai';

// 调用 xAI Grok
const client = new OpenAI({
  apiKey: 'xai-<your-api-key>',
  baseURL: 'https://$HOST/v1',
});

// 调用 OpenAI
const client2 = new OpenAI({
  apiKey: 'sk-<your-api-key>',
  baseURL: 'https://$HOST/openai/v1',
});
```

> **注意**：`baseURL` 的路径格式与 SDK 默认的 `/v1` 路径一致，仅替换域名即可无缝切换。

---

## 项目结构

```
vercel-ferry/
├── api/
│   └── grok.js          # Edge Function — 核心代理逻辑（约 50 行，无外部依赖）
├── vercel.json          # Vercel 部署与路由配置
├── package.json
└── readme.md
```

---

## 架构说明

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────┐
│  客户端 (CN)  │────▶│ Vercel Edge Proxy │────▶│ 上游 API      │
│              │     │ (api/grok.js)    │     │ (xAI/OpenAI)  │
└──────────────┘     └──────────────────┘     └──────────────┘
     ▲                      │                        │
     └──────────────────────┘────────────────────────┘
                        透传响应 + CORS Headers
```

1. **路由匹配**：`vercel.json` 的 `rewrites` 将 `/v1/*`、`/xai/v1/*`、`/openai/v1/*` 统一指向 `api/grok.js`
2. **目标识别**：`api/grok.js` 解析 URL 路径前缀，确定上游目标（xAI 或 OpenAI）
3. **请求转发**：使用 `fetch` 将请求的 `method`、`headers`（含 `Authorization`）、`body` 原样转发至上游
4. **响应回传**：上游响应原样返回客户端，并自动注入 CORS 响应头

所有逻辑运行在 Vercel Edge Runtime，基于全球边缘网络，延迟更低。

---

## 扩展支持

如需添加其他 AI 提供商（如 Anthropic Claude、Google Gemini），只需两步：

**1.** 在 `api/grok.js` 的 `PROVIDERS` 映射表中添加目标域名：

```javascript
const PROVIDERS = {
  xai:    'https://api.x.ai',
  openai: 'https://api.openai.com',
  claude: 'https://api.anthropic.com',   // 新增
};
```

**2.** 在 `vercel.json` 中添加对应路由规则：

```json
{
  "source": "/claude/v1/(.*)",
  "destination": "/api/grok"
}
```

之后即可通过 `$HOST/claude/v1/...` 进行访问。

---

## License

[MIT](LICENSE)
