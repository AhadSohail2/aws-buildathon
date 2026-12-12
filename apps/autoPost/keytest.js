import dotenv from "dotenv";
dotenv.config();

const test = async() => {
    const res = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }
  });
  const { data } = await res.json();
  const imageModels = data.filter(m => m.id.includes("dall") || m.id.includes("image"));
  console.log(imageModels.map(m => m.id));
  console.log(imageModels.map(m => m.id).join(", "));

}

test();