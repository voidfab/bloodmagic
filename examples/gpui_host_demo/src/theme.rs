use bloodmagic_gpui::ThemeId;
use gpui::{rgba, Rgba};

pub const HEADER_HEIGHT: f32 = 52.0;
pub const TOOLBAR_HEIGHT: f32 = 44.0;
pub const STATUS_HEIGHT: f32 = 34.0;
pub const CHROME_PAD: f32 = 14.0;
pub const PANE_GAP: f32 = 12.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum HostThemeId {
    Obsidian,
    Phosphor,
    Paper,
}

impl HostThemeId {
    pub const ALL: [HostThemeId; 3] = [Self::Obsidian, Self::Phosphor, Self::Paper];

    pub const fn name(self) -> &'static str {
        match self {
            Self::Obsidian => "Obsidian",
            Self::Phosphor => "Phosphor",
            Self::Paper => "Paper",
        }
    }

    pub const fn next(self) -> Self {
        match self {
            Self::Obsidian => Self::Phosphor,
            Self::Phosphor => Self::Paper,
            Self::Paper => Self::Obsidian,
        }
    }

    pub const fn to_bm_theme(self) -> ThemeId {
        match self {
            Self::Obsidian => ThemeId::Obsidian,
            Self::Phosphor => ThemeId::HighContrast,
            Self::Paper => ThemeId::PaperLight,
        }
    }

    pub const fn from_bm_theme(theme: ThemeId) -> Self {
        match theme {
            ThemeId::Obsidian => Self::Obsidian,
            ThemeId::PaperLight => Self::Paper,
            ThemeId::HighContrast => Self::Phosphor,
        }
    }

    pub const fn palette(self) -> HostPalette {
        match self {
            Self::Obsidian => HostPalette {
                bg_canvas: 0x0B0E14,
                bg_chrome: 0x111620,
                bg_panel: 0x161D2A,
                bg_pill: 0x1D2738,
                bg_active: 0x24344D,
                border: 0x263144,
                border_active: 0x58A6FF,
                text_primary: 0xE6EDF3,
                text_muted: 0x8B98AB,
                accent: 0x58A6FF,
                ok: 0x3FB950,
            },
            Self::Phosphor => HostPalette {
                bg_canvas: 0x050A07,
                bg_chrome: 0x08130C,
                bg_panel: 0x0B1A10,
                bg_pill: 0x102819,
                bg_active: 0x173B24,
                border: 0x1E4D2F,
                border_active: 0x4BFF8F,
                text_primary: 0xD8FFE5,
                text_muted: 0x76B88E,
                accent: 0x4BFF8F,
                ok: 0x6BFF9E,
            },
            Self::Paper => HostPalette {
                bg_canvas: 0xF3F1EC,
                bg_chrome: 0xFAF9F6,
                bg_panel: 0xFFFFFF,
                bg_pill: 0xEAE6DE,
                bg_active: 0xDCE8FA,
                border: 0xD6D1C7,
                border_active: 0x1E62D0,
                text_primary: 0x1B1F24,
                text_muted: 0x5C6570,
                accent: 0x1E62D0,
                ok: 0x1A7F37,
            },
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostPalette {
    pub bg_canvas: u32,
    pub bg_chrome: u32,
    pub bg_panel: u32,
    pub bg_pill: u32,
    pub bg_active: u32,
    pub border: u32,
    pub border_active: u32,
    pub text_primary: u32,
    pub text_muted: u32,
    pub accent: u32,
    pub ok: u32,
}

impl HostPalette {
    pub fn gpui_color(hex: u32) -> Rgba {
        rgba((hex << 8) | 0xFF)
    }

    pub const fn rgba_u8(hex: u32, alpha: u8) -> [u8; 4] {
        [
            ((hex >> 16) & 0xFF) as u8,
            ((hex >> 8) & 0xFF) as u8,
            (hex & 0xFF) as u8,
            alpha,
        ]
    }
}

pub fn format_telemetry_pill(gpu_us: u32, heap_allocs: u64, iosurface_id: u32, scale: f32) -> String {
    let timing = if gpu_us > 0 {
        let ms = gpu_us as f32 / 1000.0;
        format!("{gpu_us} us ({ms:.2} ms)")
    } else {
        "0 us (idle)".to_string()
    };
    format!("{timing}  |  allocs: {heap_allocs}  |  IOSurface #{iosurface_id}  |  {scale:.0}x")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn theme_cycle_and_bm_mapping() {
        assert_eq!(HostThemeId::Obsidian.next(), HostThemeId::Phosphor);
        assert_eq!(HostThemeId::Phosphor.next(), HostThemeId::Paper);
        assert_eq!(HostThemeId::Paper.next(), HostThemeId::Obsidian);

        assert_eq!(HostThemeId::Obsidian.to_bm_theme(), ThemeId::Obsidian);
        assert_eq!(HostThemeId::Phosphor.to_bm_theme(), ThemeId::HighContrast);
        assert_eq!(HostThemeId::Paper.to_bm_theme(), ThemeId::PaperLight);
    }

    #[test]
    fn palette_hex_helpers_preserve_channels() {
        assert_eq!(HostPalette::rgba_u8(0x58A6FF, 0xCC), [0x58, 0xA6, 0xFF, 0xCC]);
        let col = HostPalette::gpui_color(0x0B0E14);
        assert!((col.a - 1.0).abs() < 1e-4);
        assert!(col.b > col.r);
    }
}
