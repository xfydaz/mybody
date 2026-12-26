export const providers = {
  ollama: { name: "本机 Ollama", url: "", models: [] as string[] },
  deepseek: {
    name: "DeepSeek",
    url: "https://api.deepseek.com",
    models: ["deepseek-flash", "deepseek-v4-pro"],
  },
  openai: {
    name: "OpenAI",
    url: "https://api.openai.com/v1",
    models: [] as string[],
  },
  custom: { name: "其他兼容接口", url: "", models: [] as string[] },
};
export type Source = keyof typeof providers;
export type Cloud = Exclude<Source, "ollama">;
export type Config = {
  url: string;
  model: string;
  ready: boolean;
  env: boolean;
};
export type Configs = Record<Cloud, Config>;
