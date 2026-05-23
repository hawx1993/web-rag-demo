from api.rag import retrieve

if __name__ == "__main__":
    query = "描述下meme的项目经历"
    for doc in retrieve(query, k=3):
        print(doc["metadata"])
        print(doc["content"])
        print("-" * 80)
