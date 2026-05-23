# 本地 RAG 知识库

这是一个本地知识库问答应用：后端读取项目 `docs/` 文件夹中的 PDF、DOCX、TXT、MD 文件，写入本地 Chroma 向量库，前端提供聊天界面并调用 DeepSeek 生成回答。

## 1. 安装依赖

前端：

```bash
pnpm install
```

后端：

```bash
api/venv/bin/pip install -r api/requirements.txt
```

如果没有现成虚拟环境：

```bash
python -m venv api/venv
api/venv/bin/pip install -r api/requirements.txt
```

## 2. 配置 DeepSeek

```bash
DEEPSEEK_API_KEY="你的 DeepSeek API Key"
DEEPSEEK_MODEL="deepseek-chat"
```

如果你的 DeepSeek v4 flash 模型有专用模型 ID，把 `DEEPSEEK_MODEL` 改成该 ID。后端启动时会自动读取项目根目录 `.env`。默认接口地址是 `https://api.deepseek.com`，如需覆盖：

```bash
DEEPSEEK_BASE_URL="你的 OpenAI 兼容接口地址"
```

## 3. 启动后端

```bash
api/venv/bin/uvicorn api.main:app --reload --port 8001
```

首次使用或更新 `docs/` 文件后，重建知识库：

```bash
curl -X POST http://localhost:8001/ingest
```

## 4. 启动前端

```bash
pnpm dev
```

打开 `http://localhost:3000`，点击“重建知识库”，然后开始提问。

如果后端不是跑在 `http://localhost:8001`，启动前端前设置：

```bash
export NEXT_PUBLIC_RAG_API_URL="http://localhost:8001"
```
或者在.env文件中设置：

```bash
NEXT_PUBLIC_RAG_API_URL="http://localhost:8001"
```
### docs
docs文件夹中存放的是知识库文件，目前支持pdf、docx、txt、md文件。可自行存放pdf、docx、txt、md文件，然后启动后端时会自动读取docs文件夹中的文件，并写入本地Chroma向量库。

## 5. 命令行测试

```bash
curl -X POST http://localhost:8001/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"描述下meme的项目经历"}'
```
