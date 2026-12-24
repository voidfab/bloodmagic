mod proof;
mod theme;

use std::env;
use std::path::PathBuf;

use bloodmagic_gpui::{
    abi_version, BloodMagicView, SignalBinding, SignalId, SurfaceHost, WidgetKind,
};
use gpui::{
    div, prelude::*, px, rgb, size, App, Application, Bounds, Context, Entity, FocusHandle,
    KeyDownEvent, Window, WindowBounds, WindowOptions,
};

use crate::theme::{
    format_telemetry_pill, HostPalette, HostThemeId, HEADER_HEIGHT, STATUS_HEIGHT, TOOLBAR_HEIGHT,
};

struct BloodMagicHostApp {
    active_widget: WidgetKind,
    active_theme: HostThemeId,
    signals: SignalBinding,
    view: Entity<BloodMagicView>,
    focus_handle: FocusHandle,
    last_event: String,
}

impl BloodMagicHostApp {
    fn new(cx: &mut Context<Self>) -> Self {
        let active_widget = WidgetKind::Charts;
        let active_theme = HostThemeId::Obsidian;
        let view = cx.new(|cx| {
            let mut v = BloodMagicView::new(active_widget, 1280.0, 590.0, 2.0, cx)
                .expect("create BloodMagicView");
            let _ = v.surface_mut().set_theme(active_theme.to_bm_theme());
            v.set_needs_redraw(true);
            v
        });
        let signals = SignalBinding::from_surface(view.read(cx).surface()).unwrap_or_default();
        Self {
            active_widget,
            active_theme,
            signals,
            view,
            focus_handle: cx.focus_handle(),
            last_event: "ready".to_string(),
        }
    }

    fn select_widget(&mut self, kind: WidgetKind, window: &Window, cx: &mut Context<Self>) {
        if self.active_widget == kind {
            return;
        }
        self.active_widget = kind;
        let scale = window.scale_factor();
        let vp = window.viewport_size();
        let lw = f32::from(vp.width).max(320.0);
        let lh = (f32::from(vp.height) - HEADER_HEIGHT - TOOLBAR_HEIGHT - STATUS_HEIGHT).max(200.0);
        let theme = self.active_theme;
        self.view = cx.new(|cx| {
            let mut v = BloodMagicView::new(kind, lw, lh, scale, cx)
                .expect("switch BloodMagicView widget");
            let _ = v.surface_mut().set_theme(theme.to_bm_theme());
            v.set_needs_redraw(true);
            v
        });
        self.signals = SignalBinding::from_surface(self.view.read(cx).surface()).unwrap_or_default();
        self.last_event = format!("widget -> {}", kind.name());
        cx.notify();
    }

    fn select_theme(&mut self, theme: HostThemeId, cx: &mut Context<Self>) {
        self.active_theme = theme;
        let mut signals = self.signals;
        self.view.update(cx, |v, cx| {
            let _ = signals.push_host(
                v.surface_mut(),
                SignalId::ThemeId,
                i64::from(theme.to_bm_theme().as_raw()),
            );
            v.set_needs_redraw(true);
            cx.notify();
        });
        self.signals = signals;
        self.last_event = format!("theme -> {}", theme.name());
        cx.notify();
    }

    fn adjust_param(&mut self, delta: i64, cx: &mut Context<Self>) {
        let next = (self.signals.value(SignalId::ParamScalar) + delta).clamp(25, 400);
        let mut signals = self.signals;
        self.view.update(cx, |v, cx| {
            let _ = signals.push_host(v.surface_mut(), SignalId::ParamScalar, next);
            v.set_needs_redraw(true);
            cx.notify();
        });
        self.signals = signals;
        self.last_event = format!("param -> {next}");
        cx.notify();
    }

    fn on_key_down(&mut self, ev: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        match ev.keystroke.key.as_str() {
            "1" => self.select_widget(WidgetKind::Charts, window, cx),
            "2" => self.select_widget(WidgetKind::NodeGraph, window, cx),
            "3" => self.select_widget(WidgetKind::Optics, window, cx),
            "4" => self.select_widget(WidgetKind::Dock, window, cx),
            "5" => self.select_widget(WidgetKind::Timeline, window, cx),
            "6" => self.select_widget(WidgetKind::DevTools, window, cx),
            "7" => self.select_widget(WidgetKind::CanvasPro, window, cx),
            "8" => self.select_widget(WidgetKind::Markdown, window, cx),
            "9" => self.select_widget(WidgetKind::Tree, window, cx),
            "0" => self.select_widget(WidgetKind::EffectsSummary, window, cx),
            "+" | "=" => self.adjust_param(10, cx),
            "-" | "_" => self.adjust_param(-10, cx),
            "t" | "T" => self.select_theme(self.active_theme.next(), cx),
            other => {
                let code = other.bytes().next().map(u32::from).unwrap_or(0);
                let mut signals = self.signals;
                self.view.update(cx, |v, cx| {
                    let mods = bloodmagic_gpui::gpui_element::gpui_modifiers(ev.keystroke.modifiers);
                    let _ = v.dispatch_key(code, mods);
                    let _ = signals.pull_events(v.surface_mut());
                    cx.notify();
                });
                self.signals = signals;
                self.active_theme = HostThemeId::from_bm_theme(self.view.read(cx).surface().theme());
                self.last_event = format!("key -> {other}");
                cx.notify();
            }
        }
    }
}

impl Render for BloodMagicHostApp {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let mut signals = self.signals;
        self.view.update(cx, |v, _| {
            let _ = signals.pull_events(v.surface_mut());
        });
        self.signals = signals;
        self.active_theme = HostThemeId::from_bm_theme(self.view.read(cx).surface().theme());
        let pal = self.active_theme.palette();
        let telemetry = self.view.read(cx).last_telemetry().unwrap_or_default();
        let scale = window.scale_factor();
        let pill_label = format_telemetry_pill(
            telemetry.gpu_us,
            telemetry.heap_allocs,
            telemetry.iosurface_id,
            scale,
        );

        let header = div()
            .h(px(HEADER_HEIGHT))
            .w_full()
            .px_4()
            .flex()
            .flex_row()
            .items_center()
            .justify_between()
            .bg(HostPalette::gpui_color(pal.bg_chrome))
            .border_b_1()
            .border_color(HostPalette::gpui_color(pal.border))
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_3()
                    .child(
                        div()
                            .text_sm()
                            .font_weight(gpui::FontWeight::BOLD)
                            .text_color(HostPalette::gpui_color(pal.text_primary))
                            .child("BloodMagic Host"),
                    )
                    .child(
                        div()
                            .text_xs()
                            .text_color(HostPalette::gpui_color(pal.text_muted))
                            .child(format!("GPUI 0.2 · bm_cabi v{} · Metal", abi_version())),
                    ),
            )
            .child(
                div()
                    .px_3()
                    .py_1()
                    .rounded_full()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .bg(HostPalette::gpui_color(pal.bg_pill))
                    .border_1()
                    .border_color(HostPalette::gpui_color(pal.border))
                    .child(
                        div()
                            .w(px(8.0))
                            .h(px(8.0))
                            .rounded_full()
                            .bg(HostPalette::gpui_color(pal.ok)),
                    )
                    .child(
                        div()
                            .text_xs()
                            .text_color(HostPalette::gpui_color(pal.text_primary))
                            .child(pill_label),
                    ),
            );

        let mut widget_tabs = div().flex().flex_row().items_center().gap_2();
        for (idx, kind) in WidgetKind::ALL.into_iter().enumerate() {
            let is_active = self.active_widget == kind;
            widget_tabs = widget_tabs.child(
                div()
                    .id(("widget-tab", idx))
                    .px_3()
                    .py_1()
                    .rounded_md()
                    .text_xs()
                    .cursor_pointer()
                    .bg(HostPalette::gpui_color(if is_active {
                        pal.bg_active
                    } else {
                        pal.bg_pill
                    }))
                    .border_1()
                    .border_color(HostPalette::gpui_color(if is_active {
                        pal.border_active
                    } else {
                        pal.border
                    }))
                    .text_color(HostPalette::gpui_color(if is_active {
                        pal.text_primary
                    } else {
                        pal.text_muted
                    }))
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.select_widget(kind, window, cx);
                    }))
                    .child(format!("{} {}", idx + 1, kind.name())),
            );
        }

        let mut theme_tabs = div().flex().flex_row().items_center().gap_2().child(
            div()
                .text_xs()
                .text_color(HostPalette::gpui_color(pal.text_muted))
                .child("Theme:"),
        );
        for (idx, th) in HostThemeId::ALL.into_iter().enumerate() {
            let is_active = self.active_theme == th;
            theme_tabs = theme_tabs.child(
                div()
                    .id(("theme-tab", idx))
                    .px_3()
                    .py_1()
                    .rounded_md()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_1()
                    .text_xs()
                    .cursor_pointer()
                    .bg(HostPalette::gpui_color(if is_active {
                        pal.bg_active
                    } else {
                        pal.bg_pill
                    }))
                    .border_1()
                    .border_color(HostPalette::gpui_color(if is_active {
                        pal.border_active
                    } else {
                        pal.border
                    }))
                    .text_color(HostPalette::gpui_color(if is_active {
                        pal.text_primary
                    } else {
                        pal.text_muted
                    }))
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.select_theme(th, cx);
                    }))
                    .child(
                        div()
                            .w(px(8.0))
                            .h(px(8.0))
                            .rounded_full()
                            .bg(rgb(th.palette().accent)),
                    )
                    .child(th.name()),
            );
        }

        let toolbar = div()
            .h(px(TOOLBAR_HEIGHT))
            .w_full()
            .px_4()
            .flex()
            .flex_row()
            .items_center()
            .justify_between()
            .bg(HostPalette::gpui_color(pal.bg_panel))
            .border_b_1()
            .border_color(HostPalette::gpui_color(pal.border))
            .child(widget_tabs)
            .child(theme_tabs);

        let viewport = div()
            .flex_1()
            .w_full()
            .overflow_hidden()
            .p_2()
            .child(
                div()
                    .size_full()
                    .rounded_lg()
                    .overflow_hidden()
                    .border_1()
                    .border_color(HostPalette::gpui_color(pal.border))
                    .child(self.view.clone()),
            );

        let status = div()
            .h(px(STATUS_HEIGHT))
            .w_full()
            .px_4()
            .flex()
            .flex_row()
            .items_center()
            .justify_between()
            .bg(HostPalette::gpui_color(pal.bg_chrome))
            .border_t_1()
            .border_color(HostPalette::gpui_color(pal.border))
            .text_xs()
            .child(
                div()
                    .text_color(HostPalette::gpui_color(pal.text_muted))
                    .child(format!(
                        "Events -> BloodMagicView ({})  |  [1-9,0] Widget  [T] Theme  [+/-] Param",
                        self.last_event
                    )),
            )
            .child(
                div()
                    .text_color(HostPalette::gpui_color(pal.accent))
                    .child(format!(
                        "bm_signals[p={} ep={} sel={} sum={}] · {} · {}x{} · 0-alloc: {}",
                        self.signals.value(SignalId::ParamScalar),
                        self.signals.value(SignalId::DirtyEpoch),
                        self.signals.value(SignalId::SelectedIndex),
                        self.signals.value(SignalId::DerivedSummary),
                        self.active_widget.name(),
                        telemetry.width,
                        telemetry.height,
                        telemetry.heap_allocs == 0
                    )),
            );

        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(HostPalette::gpui_color(pal.bg_canvas))
            .track_focus(&self.focus_handle)
            .on_key_down(cx.listener(Self::on_key_down))
            .child(header)
            .child(toolbar)
            .child(viewport)
            .child(status)
    }
}

fn parse_proof_arg(args: &[String]) -> Result<Option<PathBuf>, String> {
    let Some(arg) = args.get(1) else {
        return Ok(None);
    };
    if arg == "--headless-proof" {
        let path = args
            .get(2)
            .ok_or_else(|| "missing output path after --headless-proof".to_string())?;
        return Ok(Some(PathBuf::from(path)));
    }
    Err(format!("unknown argument: {arg}"))
}

fn main() {
    let args: Vec<String> = env::args().collect();
    match parse_proof_arg(&args) {
        Ok(Some(out_path)) => {
            println!("bm_cabi ABI v{}", abi_version());
            let captures = proof::generate_proof_png(&out_path)
                .unwrap_or_else(|e| panic!("headless proof failed: {e}"));
            println!(
                "{:<15} {:<9} {:>7} {:>7} {:>7} {:>6} {:>9} {:>6} {:>8} {:>6}",
                "Widget", "Theme", "Min(us)", "Avg(us)", "Max(us)", "Allocs", "IOSurface", "ZC", "Derived", "Events"
            );
            for c in &captures {
                println!(
                    "{:<15} {:<9} {:>7} {:>7.1} {:>7} {:>6} {:>9} {:>6} {:>8} {:>6}",
                    c.kind.name(),
                    c.theme.name(),
                    c.min_us,
                    c.avg_us,
                    c.max_us,
                    c.max_allocs,
                    c.iosurface_id,
                    if c.zero_copy { "yes" } else { "no" },
                    c.derived_summary,
                    c.signal_events
                );
            }
            println!(
                "Proof PNG ({}x{}) saved to {}",
                proof::PROOF_W,
                proof::PROOF_H,
                out_path.display()
            );
        }
        Ok(None) => {
            Application::new().run(|cx: &mut App| {
                let bounds = Bounds::centered(None, size(px(1280.0), px(720.0)), cx);
                cx.open_window(
                    WindowOptions {
                        window_bounds: Some(WindowBounds::Windowed(bounds)),
                        ..Default::default()
                    },
                    |_, cx| cx.new(BloodMagicHostApp::new),
                )
                .expect("open BloodMagicHostApp window");
                cx.activate(true);
            });
        }
        Err(msg) => {
            eprintln!("error: {msg}");
            eprintln!("usage: gpui_host_demo [--headless-proof <out.png>]");
            std::process::exit(2);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cli_parses_headless_proof_flag() {
        let args = vec![
            "gpui_host_demo".to_string(),
            "--headless-proof".to_string(),
            "/tmp/proof.png".to_string(),
        ];
        assert_eq!(parse_proof_arg(&args), Ok(Some(PathBuf::from("/tmp/proof.png"))));
        assert_eq!(parse_proof_arg(&["gpui_host_demo".to_string()]), Ok(None));
        assert!(parse_proof_arg(&["gpui_host_demo".to_string(), "--headless-proof".to_string()]).is_err());
    }

    #[test]
    fn headless_capture_all_widgets_zero_alloc() {
        for kind in WidgetKind::ALL {
            let cap = proof::capture_widget(kind, HostThemeId::Obsidian, 640, 360)
                .expect("capture widget");
            assert_eq!(cap.max_allocs, 0);
            assert!(cap.iosurface_id > 0);
            assert!(cap.zero_copy);
            assert!(cap.signal_events > 0);
            assert_eq!(cap.rgba.len(), 640 * 360 * 4);
        }
    }

    #[test]
    fn proof_png_generates_2560x1440_retina() {
        let out = env::temp_dir().join(format!("bm-gpui-host-test-{}.png", std::process::id()));
        let captures = proof::generate_proof_png(&out).expect("generate proof png");
        assert_eq!(captures.len(), 10);
        let img = image::open(&out).expect("open proof png");
        assert_eq!(img.width(), 2560);
        assert_eq!(img.height(), 1440);
        let _ = std::fs::remove_file(&out);
    }
}
