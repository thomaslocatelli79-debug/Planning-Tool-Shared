//! Verifica l'ACL risolto da Tauri, non solo le stringhe nei sorgenti.
//! I file in gen/schemas sono quelli scritti da tauri-build prima dei test.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use tauri_utils::acl::resolved::Resolved;
use tauri_utils::acl::{
    capability::Capability, manifest::Manifest, ExecutionContext, ACL_MANIFESTS_FILE_NAME,
    CAPABILITIES_FILE_NAME,
};
use tauri_utils::platform::Target;
use url::Url;

fn generated_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("gen").join("schemas")
}

fn resolved_acl() -> Resolved {
    let dir = generated_dir();
    let manifests: BTreeMap<String, Manifest> = serde_json::from_str(
        &fs::read_to_string(dir.join(ACL_MANIFESTS_FILE_NAME))
            .expect("acl-manifests.json assente: tauri-build non ha generato l'ACL"),
    )
    .expect("acl-manifests.json illeggibile");
    let capabilities: BTreeMap<String, Capability> = serde_json::from_str(
        &fs::read_to_string(dir.join(CAPABILITIES_FILE_NAME))
            .expect("capabilities.json assente: tauri-build non ha generato l'ACL"),
    )
    .expect("capabilities.json illeggibile");
    assert!(
        manifests.contains_key(tauri_utils::acl::APP_ACL_KEY),
        "il permesso applicativo non è stato caricato"
    );
    let app = manifests.get(tauri_utils::acl::APP_ACL_KEY).unwrap();
    assert!(
        app.permissions.contains_key("allow-open-external-url"),
        "allow-open-external-url non è nel manifest applicativo"
    );
    let permission = &app.permissions["allow-open-external-url"];
    assert_eq!(permission.commands.allow, vec!["open_external_url".to_string()]);
    assert!(permission.commands.deny.is_empty());

    Resolved::resolve(&manifests, capabilities, Target::Windows).expect("risoluzione ACL")
}

fn remote_allows(resolved: &Resolved, command: &str, url: &str, window: &str) -> bool {
    let origin: Url = url.parse().expect(url);
    resolved
        .allowed_commands
        .get(command)
        .into_iter()
        .flatten()
        .any(|entry| {
            let window_ok = entry.windows.iter().any(|pattern| pattern.matches(window))
                || entry.webviews.iter().any(|pattern| pattern.matches(window));
            let remote_ok = matches!(
                &entry.context,
                ExecutionContext::Remote { url: pattern } if pattern.test(&origin)
            );
            window_ok && remote_ok
        })
}

#[test]
fn open_external_url_is_authorized_only_for_the_main_loopback_window() {
    let resolved = resolved_acl();
    let frontend = fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("src")
            .join("components")
            .join("domain")
            .join("external-https-link.tsx"),
    )
    .expect("frontend");
    let shell = fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("src")
            .join("lib.rs"),
    )
    .expect("lib.rs");
    assert!(frontend.contains("invoke(\"open_external_url\", { url: href })"));
    assert!(shell.contains("fn open_external_url(url: String)"));
    assert!(shell.contains("generate_handler![retry_startup, open_external_url]"));
    assert!(
        resolved.allowed_commands.contains_key("open_external_url"),
        "il comando invocato dal frontend non è autorizzato"
    );

    let capability = fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("capabilities")
            .join("open-external-url.json"),
    )
    .expect("capability");
    assert!(capability.contains("\"http://127.0.0.1:*\""));
    assert!(capability.contains("\"http://localhost:*\""));
    assert!(!capability.contains("http://*"));
    assert!(!capability.contains("https://"));

    for url in [
        "http://127.0.0.1:18765/",
        "http://127.0.0.1:18765/planning",
        "http://127.0.0.1:18765/commesse/abc?x=1",
        "http://127.0.0.1:3000/login",
        "http://127.0.0.1:19999/planning",
        "http://localhost:18765/planning",
    ] {
        assert!(
            remote_allows(&resolved, "open_external_url", url, "main"),
            "open_external_url negato per {url}"
        );
    }

    for url in [
        "https://www.google.com/maps/search/?api=1&query=Roma",
        "http://maps.google.com/maps",
        "http://192.168.1.20:18765/planning",
        "http://10.0.0.5:18765/planning",
        "https://127.0.0.1:18765/planning",
        "http://evil.example/planning",
    ] {
        assert!(
            !remote_allows(&resolved, "open_external_url", url, "main"),
            "open_external_url consentito per un'origine non prevista: {url}"
        );
    }

    assert!(
        !remote_allows(
            &resolved,
            "open_external_url",
            "http://127.0.0.1:18765/planning",
            "other"
        ),
        "la capability non deve applicarsi a una finestra diversa da main"
    );

    let local = resolved
        .allowed_commands
        .get("open_external_url")
        .unwrap()
        .iter()
        .any(|entry| {
            matches!(entry.context, ExecutionContext::Local)
                && entry.windows.iter().any(|pattern| pattern.matches("main"))
        });
    assert!(local, "lo splash locale ha perso open_external_url");

    for (command, entries) in &resolved.allowed_commands {
        if command == "open_external_url" {
            continue;
        }
        assert!(
            !command.contains("shell"),
            "permesso shell presente: {command}"
        );
        for url in ["http://127.0.0.1:18765/planning", "http://localhost:18765/"] {
            assert!(
                !remote_allows(&resolved, command, url, "main"),
                "{command} è stato esteso all'origine remota {url}; entries={entries:?}"
            );
        }
    }
}
