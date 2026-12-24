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
    format_telemetry, HostPalette, HostThemeId, CHROME_PAD, HEADER_HEIGHT, STATUS_HEIGHT, TOOLBAR_HEIGHT,
};

struct BloodMagicHostApp {
    active_widget: WidgetKind,
    active_theme: HostThemeId,
    signals: SignalBinding,
    view: Entity<BloodMagicView>,
    focus_handle: FocusHandle,
}

impl BloodMagicHostApp {
    fn new(cx: &mut Context<Self>) -> Self {
        let active_widget = WidgetKind::Charts;
        let active_theme = HostThemeId::Industrial;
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
        cx.notify();
    }

    fn select_theme(&mut self, theme: HostThemeId, cx: &mut Context<Self>) {
        if self.active_theme == theme { return; }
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
            "t" | "T" if !ev.is_held => self.select_theme(self.active_theme.next(), cx),
            other if !ev.is_held => {
                let Some(code) = bloodmagic_gpui::gpui_element::gpui_keycode(other) else {
                    return;
                };
                let mut signals = self.signals;
                self.view.update(cx, |v, cx| {
                    let mods = bloodmagic_gpui::gpui_element::gpui_modifiers(ev.keystroke.modifiers);
                    let _ = v.dispatch_key(code, mods);
                    let _ = signals.pull_events(v.surface_mut());
                    cx.notify();
                });
                self.signals = signals;
                self.active_theme = HostThemeId::from_bm_theme(self.view.read(cx).surface().theme());
                cx.notify();
            }
            _ => {}
        }
    }
}

fn studio_mark(color: gpui::Rgba) -> impl IntoElement {
    gpui::canvas(
        |_, _, _| (),
        move |bounds, _, window, _| {
            let pos = |x, y| bounds.origin + gpui::point(px(x), px(y));
            let mut path = gpui::PathBuilder::fill();
            for x in [0.0, 8.0] {
                path.move_to(pos(x, 16.0));
                path.line_to(pos(x + 6.0, 0.0));
                path.line_to(pos(x + 11.0, 0.0));
                path.line_to(pos(x + 5.0, 16.0));
                path.close();
            }
            if let Ok(mark) = path.build() {
                window.paint_path(mark, color);
            }
        },
    )
    .w(px(19.0))
    .h(px(16.0))
    .flex_shrink_0()
}

fn selector(
    id: (&'static str, usize),
    pal: HostPalette,
    active: bool,
    label: String,
) -> gpui::Stateful<gpui::Div> {
    div()
        .id(id)
        .h_full()
        .flex()
        .items_center()
        .flex_shrink_0()
        .px(px(10.0))
        .text_size(px(11.0))
        .cursor_pointer()
        .text_color(rgb(if active { pal.text_primary } else { pal.text_muted }))
        .border_b_2()
        .border_color(rgb(if active { pal.accent } else { pal.bg_panel }))
        .hover(move |s| s.bg(rgb(pal.bg_active)).text_color(rgb(pal.text_primary)))
        .child(label)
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
        let width = f32::from(window.viewport_size().width);
        let header = div()
            .h(px(HEADER_HEIGHT))
            .w_full()
            .px(px(CHROME_PAD))
            .flex()
            .flex_shrink_0()
            .items_center()
            .justify_between()
            .overflow_hidden()
            .bg(rgb(pal.bg_chrome))
            .border_b_1()
            .border_color(rgb(pal.border))
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(11.0))
                    .child(studio_mark(rgb(pal.text_primary)))
                    .child(
                        div()
                            .font_family("IBM Plex Sans Condensed")
                            .text_size(px(17.0))
                            .font_weight(gpui::FontWeight::SEMIBOLD)
                            .text_color(rgb(pal.text_primary))
                            .child("BLOODMAGIC HOST"),
                    )
                    .when(width >= 920.0, |row| {
                        row.child(
                            div()
                                .ml(px(9.0))
                                .font_family("JetBrains Mono")
                                .text_size(px(10.0))
                                .text_color(rgb(pal.text_muted))
                                .child(format!("GPUI 0.2   /   C ABI v{}   /   10 METAL WIDGETS", abi_version())),
                        )
                    }),
            )
            .when(width >= 370.0 && telemetry.frame_index > 0, |header| {
                let timing = if width >= 640.0 {
                    format_telemetry(
                        telemetry.gpu_us,
                        telemetry.heap_allocs,
                        telemetry.iosurface_id,
                        window.scale_factor(),
                    )
                } else {
                    format!("GPU {:.2} ms", telemetry.gpu_us as f32 / 1000.0)
                };
                header.child(
                    div()
                        .flex()
                        .items_center()
                        .gap(px(8.0))
                        .child(div().size(px(5.0)).bg(rgb(if telemetry.heap_allocs == 0 {
                            pal.ok
                        } else {
                            pal.accent
                        })))
                        .child(
                            div()
                                .font_family("JetBrains Mono")
                                .text_size(px(10.5))
                                .text_color(rgb(pal.text_primary))
                                .child(timing),
                        ),
                )
            });

        let mut widgets = div()
            .id("widgets")
            .h_full()
            .flex()
            .min_w_0()
            .overflow_x_scroll();
        for (idx, kind) in WidgetKind::ALL.into_iter().enumerate() {
            let name = match kind {
                WidgetKind::EffectsSummary => "Effects",
                _ => kind.name(),
            };
            let label = format!("{} {}", (idx + 1) % 10, name);
            widgets = widgets.child(
                selector(("widget-tab", idx), pal, self.active_widget == kind, label)
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.select_widget(kind, window, cx);
                    })),
            );
        }

        let mut themes = div().h_full().flex().flex_shrink_0().ml(px(8.0));
        if width >= 1180.0 {
            for (idx, theme) in HostThemeId::ALL.into_iter().enumerate() {
                themes = themes.child(
                    selector(("theme-tab", idx), pal, self.active_theme == theme, theme.name().into())
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.select_theme(theme, cx);
                        })),
                );
            }
        } else {
            themes = themes.child(
                selector(("cycle-theme", 0), pal, true, format!("[T]  {}", self.active_theme.name()))
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.select_theme(this.active_theme.next(), cx);
                    })),
            );
        }
        let toolbar = div()
            .h(px(TOOLBAR_HEIGHT))
            .w_full()
            .px(px(CHROME_PAD))
            .flex()
            .flex_shrink_0()
            .items_center()
            .justify_between()
            .bg(rgb(pal.bg_panel))
            .border_b_1()
            .border_color(rgb(pal.border))
            .child(widgets)
            .child(themes);

        let viewport = div()
            .flex_1()
            .w_full()
            .overflow_hidden()
            .child(self.view.clone());

        let status = div()
            .h(px(STATUS_HEIGHT))
            .w_full()
            .px(px(CHROME_PAD))
            .flex()
            .flex_shrink_0()
            .items_center()
            .justify_between()
            .overflow_hidden()
            .bg(rgb(pal.bg_chrome))
            .border_t_1()
            .border_color(rgb(pal.border))
            .font_family("JetBrains Mono")
            .text_size(px(10.0))
            .text_color(rgb(pal.text_muted))
            .when(width >= 480.0, |bar| {
                bar.child("[1-0] Widget    [T] Theme    [+/-] Param    [Space] Play / pause    [R] Reset")
            })
            .when(width >= 965.0 || width < 480.0, |bar| {
                bar.child(format!(
                    "PARAM {}    EPOCH {}    SEL {}    SUM {}    /    {} x {}",
                    self.signals.value(SignalId::ParamScalar),
                    self.signals.value(SignalId::DirtyEpoch),
                    self.signals.value(SignalId::SelectedIndex),
                    self.signals.value(SignalId::DerivedSummary),
                    telemetry.width,
                    telemetry.height,
                ))
            });

        div()
            .size_full()
            .flex()
            .flex_col()
            .font_family("Inter")
            .font_weight(gpui::FontWeight::MEDIUM)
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
                let _ = cx.text_system().add_fonts(vec![
                    theme::FONT_HEADING.into(),
                    theme::FONT_INTERFACE.into(),
                    theme::FONT_READOUT.into(),
                ]);
                let bounds = Bounds::centered(None, size(px(1280.0), px(720.0)), cx);
                cx.open_window(
                    WindowOptions {
                        window_bounds: Some(WindowBounds::Windowed(bounds)),
                        ..Default::default()
                    },
                    |window, cx| {
                        let host = cx.new(BloodMagicHostApp::new);
                        host.read(cx).focus_handle.focus(window);
                        host
                    },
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
            let cap = proof::capture_widget(kind, HostThemeId::Industrial, 640, 360)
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
