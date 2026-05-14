export {};

declare global {
  interface Window {
    tidioChatApi?: {
      open: () => void;
      show: () => void;
      hide: () => void;
      close?: () => void;
      on: (event: string, callback: () => void) => void;
      display?: (visible: boolean) => void;
      addVisitorTags?: (tags: string[]) => void;
    };
  }

  interface Document {
    tidioIdentify?: Record<string, string>;
    tidioChatLang?: string;
  }
}
