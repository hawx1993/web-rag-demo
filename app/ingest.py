from api.rag import ingest_docs

if __name__ == "__main__":
    result = ingest_docs()
    print(f"知识库构建完成：{result['files']} 个文件，{result['chunks']} 个分片")
    for warning in result["warnings"]:
        print(f"警告：{warning}")
