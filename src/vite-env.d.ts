interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly [key: string]: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
  readonly hot?: {
    readonly accept: () => void;
    readonly dispose: (callback: () => void) => void;
    readonly invalidate: () => void;
    readonly on: (event: string, callback: (data: any) => void) => void;
    readonly send: (event: string, data: any) => void;
  };
}

declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}
