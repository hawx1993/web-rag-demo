"use client";

import { FormEvent, useMemo, useState } from "react";

type Source = {
  content: string;
  metadata?: {
    source?: string;
    filename?: string;
    chunk?: number;
  };
  distance?: number | null;
};

type ChatResponse = {
  answer: string;
  sources: Source[];
};

type IngestResponse = {
  files: number;
  chunks: number;
  warnings: string[];
};

export default function Home() {
  const apiUrl = useMemo(
    () => process.env.NEXT_PUBLIC_RAG_API_URL ?? "http://localhost:8000",
    [],
  );
  const [question, setQuestion] = useState("描述下meme的项目经历");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [status, setStatus] = useState("先启动后端，然后重建知识库或直接提问。");
  const [isLoading, setIsLoading] = useState(false);

  async function rebuildIndex() {
    setIsLoading(true);
    setStatus("正在读取 docs 文件夹并重建知识库...");
    setAnswer("");
    setSources([]);

    try {
      const response = await fetch(`${apiUrl}/ingest`, { method: "POST" });
      const data = (await response.json()) as IngestResponse | { detail?: string };
      if (!response.ok) {
        throw new Error("detail" in data ? data.detail : "重建知识库失败");
      }
      const result = data as IngestResponse;
      const warningText = result.warnings.length ? `，${result.warnings.length} 个文件有警告` : "";
      setStatus(`知识库已更新：${result.files} 个文件，${result.chunks} 个分片${warningText}。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "重建知识库失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;

    setIsLoading(true);
    setStatus("正在检索本地知识库并调用 DeepSeek...");
    setAnswer("");
    setSources([]);

    try {
      const response = await fetch(`${apiUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = (await response.json()) as ChatResponse | { detail?: string };
      if (!response.ok) {
        throw new Error("detail" in data ? data.detail : "问答请求失败");
      }
      const result = data as ChatResponse;
      setAnswer(result.answer);
      setSources(result.sources ?? []);
      setStatus("回答完成。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "问答请求失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <section className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl shadow-black/30">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="mb-3 text-sm font-medium uppercase tracking-[0.3em] text-cyan-300">
                Local RAG
              </p>
              <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
                本地知识库问答
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
                读取项目里的 docs 文件夹，使用本地 Chroma 向量库检索，再把相关片段交给 DeepSeek 生成回答。
              </p>
            </div>
            <button
              type="button"
              onClick={rebuildIndex}
              disabled={isLoading}
              className="rounded-full bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              重建知识库
            </button>
          </div>
          <p className="mt-6 rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-slate-300">
            {status}
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <form onSubmit={askQuestion} className="flex flex-col gap-4">
              <label htmlFor="question" className="text-sm font-medium text-slate-300">
                输入问题
              </label>
              <div className="relative">
                <textarea
                  id="question"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  maxLength={50}
                  rows={5}
                  className="w-full resize-none rounded-2xl border border-white/10 bg-slate-900 p-4 pb-10 text-base leading-7 text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-cyan-300"
                  placeholder="例如：描述下meme的项目经历"
                />
                <span className="absolute bottom-3 right-4 text-[14px] text-green-500">
                  {question.length}/50
                </span>
              </div>
              <button
                type="submit"
                disabled={isLoading || !question.trim()}
                className="rounded-2xl bg-blue-500 px-5 py-3 font-semibold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading ? "处理中..." : "开始提问"}
              </button>
            </form>

            <div className="mt-6 min-h-64 rounded-2xl border border-white/10 bg-slate-900 p-5">
              <h2 className="mb-4 text-lg font-semibold">回答</h2>
              {answer ? (
                <p className="whitespace-pre-wrap text-base leading-8 text-slate-100">{answer}</p>
              ) : (
                <p className="text-slate-500">等待提问后显示回答。</p>
              )}
            </div>
          </div>

          <aside className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <h2 className="text-lg font-semibold">引用来源</h2>
            <div className="mt-4 flex flex-col gap-4">
              {sources.length ? (
                sources.map((source, index) => (
                  <article key={`${source.metadata?.source ?? "source"}-${index}`} className="rounded-2xl bg-slate-900 p-4">
                    <h3 className="font-medium text-cyan-200">
                      {source.metadata?.filename ?? source.metadata?.source ?? `来源 ${index + 1}`}
                    </h3>
                    <p className="mt-2 line-clamp-5 text-sm leading-6 text-slate-300">
                      {source.content}
                    </p>
                  </article>
                ))
              ) : (
                <p className="text-sm leading-6 text-slate-500">
                  回答完成后会显示检索到的文档片段。
                </p>
              )}
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
