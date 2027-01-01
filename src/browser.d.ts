// Fonctions de Chrome et d'Edge que TypeScript ne connaît pas encore
interface FolderRequest {
  id: string;
  mode: "read" | "readwrite";
}
interface Window {
  /** absente de Firefox et de Safari */
  showDirectoryPicker?: (options: FolderRequest) => Promise<FileSystemDirectoryHandle>;
}
interface FileSystemHandle {
  requestPermission(options: Pick<FolderRequest, "mode">): Promise<PermissionState>;
}
/** Texte d'un mode d'emploi, intégré par esbuild. */
declare module "*.html" {
  const text: string;
  export default text;
}
