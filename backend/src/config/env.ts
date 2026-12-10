export interface Config {
  port: number;
}

export function loadConfig(_env: NodeJS.ProcessEnv): Config {
  return { port: 0 };
}
