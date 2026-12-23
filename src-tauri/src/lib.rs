use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::path::BaseDirectory;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Emitter, Manager, RunEvent, Url, WebviewWindow};

const PRODUCT_FOLDER: &str = "PlanningTool";
const DEFAULT_PORT: u16 = 18765;
const DEFAULT_BIND: &str = "127.0.0.1";
const HEALTH_PATH: &str = "/api/health";
const STARTUP_TIMEOUT_MS: u64 = 90_000;
const USER_ERROR: &str =
    "Planning Tool non è riuscito ad avviarsi. Riprova oppure consulta il log tecnico.";

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    app_mode: String,
    server_url: String,
    port: u16,
    bind: String,
    health_path: String,
    startup_timeout_ms: u64,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            app_mode: "local".into(),
            server_url: format!("http://{DEFAULT_BIND}:{DEFAULT_PORT}"),
            port: DEFAULT_PORT,
            bind: DEFAULT_BIND.into(),
            health_path: HEALTH_PATH.into(),
            startup_timeout_ms: STARTUP_TIMEOUT_MS,
        }
    }
}

struct BackendState {
    child: Option<Child>,
    we_spawned: bool,
    reused: bool,
}

impl Default for BackendState {
    fn default() -> Self {
        Self {
            child: None,
            we_spawned: false,
            reused: false,
        }
    }
}

fn data_root() -> PathBuf {
    if let Ok(over) = std::env::var("PLANNING_DATA_DIR") {
        if !over.trim().is_empty() {
            return PathBuf::from(over);
        }
    }
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
        format!("{home}\\AppData\\Local")
    });
    PathBuf::from(local).join(PRODUCT_FOLDER)
}

fn ensure_dirs(root: &Path) {
    for name in ["data", "backups", "logs", "config", "runtime"] {
        let _ = fs::create_dir_all(root.join(name));
    }
}

fn load_or_create_config(root: &Path) -> AppConfig {
    let path = root.join("config").join("app.json");
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(cfg) = serde_json::from_str::<AppConfig>(&raw) {
            return cfg;
        }
        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) {
            let mut cfg = AppConfig::default();
            if value.get("APP_MODE").and_then(|v| v.as_str()) == Some("remote")
                || value.get("appMode").and_then(|v| v.as_str()) == Some("remote")
            {
                cfg.app_mode = "remote".into();
            }
            if let Some(url) = value
                .get("APP_SERVER_URL")
                .and_then(|v| v.as_str())
                .or_else(|| value.get("serverUrl").and_then(|v| v.as_str()))
            {
                cfg.server_url = url.trim_end_matches('/').to_string();
            }
            return cfg;
        }
    }
    let cfg = AppConfig::default();
    let _ = fs::write(path, serde_json::to_string_pretty(&cfg).unwrap_or_default());
    cfg
}

fn append_log(root: &Path, message: &str) {
    let line = format!("[{}] {message}\n", chrono_like_now());
    let _ = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(root.join("logs").join("shell.log"))
        .and_then(|mut f| f.write_all(line.as_bytes()));
}

fn chrono_like_now() -> String {
    // Timestamp locale semplice senza crate extra.
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("epoch:{secs}")
}

fn probe_http(host: &str, port: u16, path: &str) -> bool {
    let addr = format!("{host}:{port}");
    let Ok(sock) = addr.parse::<std::net::SocketAddr>() else {
        return false;
    };
    let Ok(mut stream) = TcpStream::connect_timeout(&sock, Duration::from_secs(2)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let request = format!(
        "GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut buf = String::new();
    let _ = stream.read_to_string(&mut buf);
    buf.contains("\"ok\":true")
        || buf.contains("HTTP/1.1 200")
        || buf.contains("HTTP/1.0 200")
        || buf.contains("HTTP/1.1 302")
        || buf.contains("HTTP/1.1 307")
}

fn wait_healthy(cfg: &AppConfig, timeout_ms: u64) -> bool {
    let host = if cfg.bind.is_empty() {
        DEFAULT_BIND
    } else {
        cfg.bind.as_str()
    };
    let deadline = Instant::now() + Duration::from_millis(timeout_ms.max(200));
    while Instant::now() < deadline {
        if probe_http(host, cfg.port, &cfg.health_path) || probe_http(host, cfg.port, "/login") {
            return true;
        }
        thread::sleep(Duration::from_millis(400));
    }
    false
}

fn is_loopback_host(host: &str) -> bool {
    let host = host.trim_matches(|c| c == '[' || c == ']');
    if host.eq_ignore_ascii_case("localhost") {
        return true;
    }
    match host.parse::<std::net::IpAddr>() {
        Ok(ip) => ip.is_loopback(),
        Err(_) => false,
    }
}

fn is_allowed_external_url(url: &Url) -> bool {
    if url.scheme() != "https" {
        return false;
    }
    let host = url.host_str().unwrap_or("");
    if host.is_empty() || is_loopback_host(host) {
        return false;
    }
    url.username().is_empty() && url.password().is_none()
}

fn open_external(url: &str) -> Result<(), String> {
    let parsed = Url::parse(url).map_err(|_| "Collegamento non valido.".to_string())?;
    if !is_allowed_external_url(&parsed) {
        return Err("Questo collegamento non può essere aperto.".into());
    }
    #[cfg(windows)]
    {
        use std::ffi::OsStr;
        use std::os::windows::ffi::OsStrExt;
        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: *mut std::ffi::c_void,
                lp_operation: *const u16,
                lp_file: *const u16,
                lp_parameters: *const u16,
                lp_directory: *const u16,
                n_show_cmd: i32,
            ) -> isize;
        }
        let operation: Vec<u16> = OsStr::new("open").encode_wide().chain(Some(0)).collect();
        let file: Vec<u16> = OsStr::new(parsed.as_str())
            .encode_wide()
            .chain(Some(0))
            .collect();
        let rc = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                operation.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            )
        };
        if rc <= 32 {
            let msg = format!("Impossibile aprire il collegamento nel browser (codice {rc}).");
            append_log(&data_root(), &msg);
            return Err(msg);
        }
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        Command::new("xdg-open")
            .arg(parsed.as_str())
            .spawn()
            .map_err(|e| format!("Impossibile aprire il collegamento: {e}"))?;
        Ok(())
    }
}

fn resource_candidates(app: &AppHandle, name: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(p) = app.path().resolve(name, BaseDirectory::Resource) {
        out.push(p);
    }
    if let Ok(dir) = app.path().resource_dir() {
        out.push(dir.join(name));
        out.push(dir.join("resources").join(name));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            out.push(dir.join("resources").join(name));
            out.push(dir.join(name));
        }
    }
    out
}

fn find_resource(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    resource_candidates(app, name)
        .into_iter()
        .find(|p| p.exists())
        .ok_or_else(|| format!("Risorsa mancante nel pacchetto: {name}"))
}

fn to_normal_path(path: PathBuf) -> PathBuf {
    let raw = path.to_string_lossy();
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path
    }
}

fn spawn_backend(app: &AppHandle, cfg: &AppConfig, root: &Path) -> Result<Child, String> {
    let node = to_normal_path(find_resource(app, "planning-node.exe")?);
    let script = to_normal_path(find_resource(app, "desktop-backend.mjs")?);
    if !node.exists() {
        return Err(format!("Runtime Node non trovato nel pacchetto ({})", node.display()));
    }
    if !script.exists() {
        return Err(format!("Launcher backend non trovato nel pacchetto ({})", script.display()));
    }
    append_log(root, &format!("spawn node={} script={}", node.display(), script.display()));
    let log_file = root.join("logs").join("backend-spawn.log");
    let log = fs::File::create(&log_file).ok();
    let err = fs::File::create(root.join("logs").join("backend-spawn.err.log")).ok();
    let mut command = Command::new(&node);
    command
        .arg(&script)
        .current_dir(
            to_normal_path(
                script
                    .parent()
                    .unwrap_or(node.parent().unwrap_or(Path::new(".")))
                    .to_path_buf(),
            ),
        )
        .env("PLANNING_PACKAGED", "1")
        .env("PLANNING_DATA_DIR", root.as_os_str())
        .env("PLANNING_BACKUP_DIR", root.join("backups"))
        .env("PLANNING_LOG_DIR", root.join("logs"))
        .env("NODE_ENV", "production")
        .env("PORT", cfg.port.to_string())
        .env("HOSTNAME", &cfg.bind)
        .env("HOST", &cfg.bind)
        .stdin(Stdio::null());
    if let Some(out) = log {
        command.stdout(Stdio::from(out));
    } else {
        command.stdout(Stdio::null());
    }
    if let Some(e) = err {
        command.stderr(Stdio::from(e));
    } else {
        command.stderr(Stdio::null());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.spawn().map_err(|e| format!("Impossibile avviare il backend: {e}"))
}

fn kill_child(child: &mut Child) {
    let pid = child.id();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    let _ = child.kill();
}

fn navigate_to(window: &WebviewWindow, url: &str) -> Result<(), String> {
    let parsed = Url::parse(url).map_err(|e| e.to_string())?;
    window.navigate(parsed).map_err(|e| e.to_string())
}

fn startup(app: &AppHandle) -> Result<(), String> {
    let root = data_root();
    ensure_dirs(&root);
    let cfg = load_or_create_config(&root);
    append_log(&root, &format!("startup mode={} url={}", cfg.app_mode, cfg.server_url));

    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Finestra principale assente.".to_string())?;

    if cfg.app_mode == "remote" {
        if wait_healthy(&cfg, 8_000) || probe_http_url(&cfg.server_url) {
            navigate_to(&window, &cfg.server_url)?;
            return Ok(());
        }
        return Err(USER_ERROR.into());
    }

    if cfg!(debug_assertions) {
        let mut dev_cfg = cfg.clone();
        dev_cfg.port = 3000;
        dev_cfg.bind = "127.0.0.1".into();
        dev_cfg.server_url = "http://127.0.0.1:3000".into();
        if wait_healthy(&dev_cfg, cfg.startup_timeout_ms) {
            {
                let state = app.state::<Mutex<BackendState>>();
                let mut g = state.lock().map_err(|e| e.to_string())?;
                g.reused = true;
                g.we_spawned = false;
            }
            navigate_to(&window, &dev_cfg.server_url)?;
            return Ok(());
        }
        return Err(USER_ERROR.into());
    }

    if wait_healthy(&cfg, 2_000) {
        {
            let state = app.state::<Mutex<BackendState>>();
            let mut g = state.lock().map_err(|e| e.to_string())?;
            g.reused = true;
            g.we_spawned = false;
        }
        append_log(&root, "reuse healthy backend");
        navigate_to(&window, &cfg.server_url)?;
        return Ok(());
    }

    let child = spawn_backend(app, &cfg, &root)?;
    {
        let state = app.state::<Mutex<BackendState>>();
        let mut g = state.lock().map_err(|e| e.to_string())?;
        g.child = Some(child);
        g.we_spawned = true;
        g.reused = false;
    }

    if wait_healthy(&cfg, cfg.startup_timeout_ms) {
        navigate_to(&window, &cfg.server_url)?;
        append_log(&root, "backend healthy, window loaded");
        Ok(())
    } else {
        Err(USER_ERROR.into())
    }
}

fn probe_http_url(url: &str) -> bool {
    if let Ok(parsed) = Url::parse(url) {
        let host = parsed.host_str().unwrap_or(DEFAULT_BIND);
        let port = parsed.port_or_known_default().unwrap_or(443);
        return probe_http(host, port, parsed.path());
    }
    false
}

fn report_failure(app: &AppHandle, message: &str) {
    let root = data_root();
    append_log(&root, &format!("startup failed: {message}"));
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("startup-failed", serde_json::json!({ "message": message }));
        let _ = window.eval(&format!(
            "document.getElementById('status') && (document.getElementById('status').textContent = {}); document.getElementById('retry') && document.getElementById('retry').classList.add('visible');",
            serde_json::to_string(message).unwrap_or_else(|_| "\"errore\"".into())
        ));
    }
}

#[tauri::command]
fn retry_startup(app: AppHandle) -> Result<(), String> {
    startup(&app).map_err(|e| {
        report_failure(&app, &e);
        e
    })
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    open_external(&url)
}

fn is_internal_url(url: &Url, expected: &str) -> bool {
    let host = url.host_str().unwrap_or("");
    if url.scheme() == "tauri" || url.scheme() == "about" || host == "tauri.localhost" || host == "asset.localhost" {
        return true;
    }
    if let Ok(expected_url) = Url::parse(expected) {
        if url.scheme() == expected_url.scheme()
            && url.host_str() == expected_url.host_str()
            && url.port_or_known_default() == expected_url.port_or_known_default()
        {
            return true;
        }
    }
    (url.scheme() == "http" || url.scheme() == "https") && is_loopback_host(host)
}

fn navigation_allowed(url: &Url, expected: &str) -> bool {
    if is_internal_url(url, expected) {
        return true;
    }
    if is_allowed_external_url(url) {
        let _ = open_external(url.as_str());
        return false;
    }
    false
}

fn handle_new_window(url: &Url, expected: &str) -> NewWindowResponse<tauri::Wry> {
    if is_allowed_external_url(url) {
        if let Err(err) = open_external(url.as_str()) {
            append_log(&data_root(), &format!("on_new_window: {err}"));
        }
        return NewWindowResponse::Deny;
    }
    if is_internal_url(url, expected) {
        return NewWindowResponse::Allow;
    }
    NewWindowResponse::Deny
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(Mutex::new(BackendState::default()))
        .invoke_handler(tauri::generate_handler![retry_startup, open_external_url])
        .setup(|app| {
            let root = data_root();
            ensure_dirs(&root);
            let cfg = load_or_create_config(&root);
            let expected = if cfg!(debug_assertions) {
                "http://127.0.0.1:3000".to_string()
            } else {
                cfg.server_url.clone()
            };
            let expected_nav = expected.clone();
            let expected_win = expected.clone();
            let window = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("Planning Tool")
            .inner_size(1440.0, 900.0)
            .min_inner_size(1024.0, 700.0)
            .resizable(true)
            .maximizable(true)
            .devtools(cfg!(debug_assertions))
            // Windows/WebView2: il file-drop nativo Tauri intercetta HTML5 drag&drop.
            .disable_drag_drop_handler()
            .on_navigation(move |url| navigation_allowed(&url, &expected_nav))
            .on_new_window(move |url, _features| handle_new_window(&url, &expected_win))
            .build()?;
            let _ = window;
            let handle = app.handle().clone();
            thread::spawn(move || match startup(&handle) {
                Ok(()) => {}
                Err(err) => report_failure(&handle, &err),
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("errore avvio Planning Tool")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                let state = app.state::<Mutex<BackendState>>();
                let mut g = match state.lock() {
                    Ok(guard) => guard,
                    Err(_) => return,
                };
                if g.we_spawned && !g.reused {
                    if let Some(mut child) = g.child.take() {
                        kill_child(&mut child);
                    }
                }
            }
        });
}

#[cfg(test)]
mod external_url_acl_guard {
    use super::is_allowed_external_url;

    #[test]
    fn rejects_unsafe_urls_before_opening_a_browser() {
        let rejected = [
            "http://maps.google.com/maps",
            "https://127.0.0.1/maps",
            "https://127.0.0.2/maps",
            "https://localhost/maps",
            "https://[::1]/maps",
            "https://user:pass@example.com/maps",
            "file:///C:/Windows/win.ini",
        ];
        for url in rejected {
            let parsed = tauri::Url::parse(url).unwrap_or_else(|error| panic!("{url}: {error}"));
            assert!(!is_allowed_external_url(&parsed), "{url}");
        }
        assert!(tauri::Url::parse("not a url").is_err());
        match tauri::Url::parse("javascript:alert(1)") {
            Err(_) => {}
            Ok(url) => assert!(!is_allowed_external_url(&url)),
        }
    }
}
