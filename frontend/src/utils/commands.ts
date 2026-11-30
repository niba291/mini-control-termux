export interface CommandInfo {
  name: string;
  description: string;
  icon: string;
}

export interface QuickCommand {
  command: string;
  label: string;
  icon: string;
}

export interface QuickCommandGroup {
  title: string;
  commands: QuickCommand[];
}

export const PATH_COMMANDS = new Set([
  "cd",
  "ls",
  "cat",
  "less",
  "head",
  "tail",
  "grep",
  "find",
  "tree",
  "mkdir",
  "rmdir",
  "rm",
  "cp",
  "mv",
  "touch",
  "ln",
  "chmod",
  "chown",
  "du",
  "stat",
  "tar",
  "zip",
  "unzip",
  "nano",
  "vim",
  "code",
  "open",
  "termux-open",
]);

export const COMMAND_CATALOG: CommandInfo[] = [
  { name: "ls", description: "Listar archivos y carpetas", icon: "📁" },
  { name: "cd", description: "Cambiar de directorio", icon: "📂" },
  { name: "pwd", description: "Mostrar ruta actual", icon: "📍" },
  { name: "cat", description: "Mostrar contenido de un archivo", icon: "📄" },
  { name: "less", description: "Ver archivo por páginas", icon: "📖" },
  { name: "head", description: "Primeras líneas de un archivo", icon: "⬆️" },
  { name: "tail", description: "Últimas líneas de un archivo", icon: "⬇️" },
  { name: "grep", description: "Buscar texto en archivos", icon: "🔎" },
  { name: "find", description: "Buscar archivos por nombre", icon: "🔍" },
  { name: "tree", description: "Mostrar árbol de directorios", icon: "🌳" },
  { name: "mkdir", description: "Crear carpeta", icon: "📁" },
  { name: "rmdir", description: "Eliminar carpeta vacía", icon: "🗑️" },
  { name: "rm", description: "Eliminar archivos o carpetas", icon: "🗑️" },
  { name: "cp", description: "Copiar archivos", icon: "📋" },
  { name: "mv", description: "Mover o renombrar", icon: "🚚" },
  { name: "touch", description: "Crear archivo vacío", icon: "📄" },
  { name: "ln", description: "Crear enlace simbólico", icon: "🔗" },
  { name: "chmod", description: "Cambiar permisos", icon: "🔐" },
  { name: "chown", description: "Cambiar propietario", icon: "👤" },
  { name: "du", description: "Tamaño de carpetas", icon: "📦" },
  { name: "df", description: "Espacio en disco", icon: "💾" },
  { name: "stat", description: "Información de un archivo", icon: "ℹ️" },
  { name: "tar", description: "Empaquetar o extraer tar", icon: "🗜️" },
  { name: "zip", description: "Comprimir en zip", icon: "🗜️" },
  { name: "unzip", description: "Extraer zip", icon: "📦" },
  { name: "echo", description: "Imprimir texto", icon: "💬" },
  { name: "printf", description: "Imprimir texto formateado", icon: "💬" },
  { name: "clear", description: "Limpiar la pantalla", icon: "🧹" },
  { name: "history", description: "Ver historial de comandos", icon: "🕘" },
  { name: "ps", description: "Listar procesos", icon: "⚙️" },
  { name: "top", description: "Monitor de procesos", icon: "📊" },
  { name: "htop", description: "Monitor interactivo", icon: "📊" },
  { name: "kill", description: "Terminar un proceso", icon: "🛑" },
  { name: "pkill", description: "Terminar por nombre", icon: "🛑" },
  { name: "free", description: "Uso de memoria", icon: "🧠" },
  { name: "uname", description: "Información del sistema", icon: "🖥️" },
  { name: "whoami", description: "Usuario actual", icon: "👤" },
  { name: "date", description: "Fecha y hora", icon: "📅" },
  { name: "uptime", description: "Tiempo encendido", icon: "⏱️" },
  { name: "env", description: "Variables de entorno", icon: "🌱" },
  { name: "export", description: "Definir variable de entorno", icon: "🌱" },
  { name: "curl", description: "Peticiones HTTP", icon: "🌐" },
  { name: "wget", description: "Descargar archivos", icon: "🌐" },
  { name: "ping", description: "Comprobar conectividad", icon: "📡" },
  { name: "ip", description: "Información de red", icon: "📡" },
  { name: "ssh", description: "Conectar por SSH", icon: "🔐" },
  { name: "scp", description: "Copiar por SSH", icon: "📤" },
  { name: "rsync", description: "Sincronizar archivos", icon: "🔄" },
  { name: "git", description: "Control de versiones", icon: "🌿" },
  { name: "node", description: "Ejecutar Node.js", icon: "🟢" },
  { name: "npm", description: "Gestor de paquetes Node", icon: "📦" },
  { name: "npx", description: "Ejecutar paquete Node", icon: "📦" },
  { name: "python", description: "Ejecutar Python", icon: "🐍" },
  { name: "pip", description: "Gestor de paquetes Python", icon: "🐍" },
  { name: "cargo", description: "Herramientas de Rust", icon: "🦀" },
  { name: "rustc", description: "Compilador de Rust", icon: "🦀" },
  { name: "pkg", description: "Gestor de paquetes Termux", icon: "📦" },
  { name: "apt", description: "Gestor de paquetes Debian", icon: "📦" },
  { name: "nano", description: "Editor de texto simple", icon: "📝" },
  { name: "vim", description: "Editor de texto avanzado", icon: "📝" },
  { name: "code", description: "Abrir en VS Code", icon: "💻" },
  { name: "open", description: "Abrir archivo o URL", icon: "📂" },
  { name: "termux-battery-status", description: "Estado de la batería", icon: "🔋" },
  { name: "termux-info", description: "Información de Termux", icon: "📱" },
  {
    name: "termux-wifi-connectioninfo",
    description: "Información del WiFi",
    icon: "📶",
  },
  { name: "termux-open", description: "Abrir con una app", icon: "📱" },
  { name: "sudo", description: "Ejecutar como root", icon: "🛡️" },
  { name: "exit", description: "Cerrar la sesión", icon: "🚪" },
];

export const QUICK_COMMAND_GROUPS: QuickCommandGroup[] = [
  {
    title: "Archivos",
    commands: [
      { command: "ls -la", label: "Listar todo", icon: "📁" },
      { command: "pwd", label: "Ruta actual", icon: "📍" },
      { command: "du -sh .", label: "Tamaño de la carpeta", icon: "📦" },
      {
        command: "find . -maxdepth 2 -type f",
        label: "Buscar archivos",
        icon: "🔍",
      },
      { command: "df -h", label: "Espacio en disco", icon: "💾" },
    ],
  },
  {
    title: "Sistema",
    commands: [
      { command: "uname -a", label: "Sistema operativo", icon: "🖥️" },
      { command: "whoami", label: "Usuario actual", icon: "👤" },
      { command: "date", label: "Fecha y hora", icon: "📅" },
      { command: "uptime", label: "Tiempo encendido", icon: "⏱️" },
      { command: "ps -A", label: "Procesos activos", icon: "⚙️" },
      { command: "free -h", label: "Memoria", icon: "🧠" },
    ],
  },
  {
    title: "Red",
    commands: [
      { command: "ip addr", label: "Interfaces de red", icon: "📡" },
      {
        command: "ping -c 4 8.8.8.8",
        label: "Probar conexión",
        icon: "🌐",
      },
      {
        command: "curl -I https://example.com",
        label: "Probar HTTP",
        icon: "🌐",
      },
      {
        command: "termux-wifi-connectioninfo",
        label: "WiFi actual",
        icon: "📶",
      },
    ],
  },
  {
    title: "Termux",
    commands: [
      {
        command: "termux-battery-status",
        label: "Estado de batería",
        icon: "🔋",
      },
      { command: "termux-info", label: "Info de Termux", icon: "📱" },
      { command: "pkg update", label: "Actualizar paquetes", icon: "📦" },
      {
        command: "pkg list-installed",
        label: "Paquetes instalados",
        icon: "📋",
      },
    ],
  },
  {
    title: "Desarrollo",
    commands: [
      { command: "git status", label: "Estado de Git", icon: "🌿" },
      {
        command: "git log --oneline -10",
        label: "Últimos commits",
        icon: "🌿",
      },
      { command: "node --version", label: "Versión de Node", icon: "🟢" },
      { command: "python --version", label: "Versión de Python", icon: "🐍" },
      { command: "cargo build", label: "Compilar Rust", icon: "🦀" },
    ],
  },
];
