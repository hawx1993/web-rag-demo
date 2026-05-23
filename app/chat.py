from api.rag import answer_question

if __name__ == "__main__":
    result = answer_question("描述下meme的项目经历")
    print(result["answer"])
