// Vite-specific module declarations
declare module '*.css' {
  const content: string;
  export default content;
}
declare module '*.svg' {
  const content: string;
  export default content;
}
declare module '*.png' {
  const content: string;
  export default content;
}
declare module '*.jpg' {
  const content: string;
  export default content;
}

// PWA install prompt
interface Window {
  __modawinInstallPrompt: () => BeforeInstallPromptEvent | null;
}
