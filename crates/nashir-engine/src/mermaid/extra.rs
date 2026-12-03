//! `timeline`, `quadrantChart` and `xychart-beta`.

use super::scene::*;
use super::{statements, MermaidError};

const SERIES: [&str; 8] = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7"];

fn unquote(s: &str) -> String {
    let s = s.trim();
    if s.len() >= 2 && s.starts_with('"') && s.ends_with('"') {
        s[1..s.len() - 1].to_owned()
    } else {
        s.to_owned()
    }
}

/// Greedy word wrap at `max` points.
fn wrap(text: &str, size: f32, max: f32) -> Vec<String> {
    let mut lines = Vec::new();
    let mut cur = String::new();
    for word in text.split_whitespace() {
        let cand = if cur.is_empty() {
            word.to_owned()
        } else {
            format!("{cur} {word}")
        };
        if !cur.is_empty() && text_width(&cand, size) > max {
            lines.push(std::mem::take(&mut cur));
            cur = word.to_owned();
        } else {
            cur = cand;
        }
    }
    if !cur.is_empty() {
        lines.push(cur);
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn number(v: f64) -> String {
    let r = (v * 100.0).round() / 100.0;
    if r == r.trunc() {
        format!("{}", r as i64)
    } else {
        format!("{r}")
    }
}

// ----------------------------------------------------------- timeline

struct Period {
    label: String,
    events: Vec<String>,
    section: Option<usize>,
}

pub fn timeline(src: &str) -> Result<Scene, MermaidError> {
    let mut title = None;
    let mut sections: Vec<String> = Vec::new();
    let mut periods: Vec<Period> = Vec::new();
    let mut lines = statements(src);
    let _header = lines.next();
    for line in lines {
        let s = line.trim();
        if s.is_empty() || s.starts_with("%%") {
            continue;
        }
        if let Some(t) = s.strip_prefix("title ") {
            title = Some(unquote(t));
            continue;
        }
        if let Some(t) = s.strip_prefix("section ") {
            sections.push(unquote(t));
            continue;
        }
        if s == "title" || s == "section" || s.starts_with("direction") {
            continue;
        }
        if s.starts_with(':') {
            // More events for the period above.
            if let Some(last) = periods.last_mut() {
                for e in s.split(':').map(str::trim).filter(|e| !e.is_empty()) {
                    last.events.push(unquote(e));
                }
            }
            continue;
        }
        let mut parts = s.split(':').map(str::trim);
        let label = unquote(parts.next().unwrap_or_default());
        periods.push(Period {
            label,
            events: parts.filter(|e| !e.is_empty()).map(unquote).collect(),
            section: if sections.is_empty() {
                None
            } else {
                Some(sections.len() - 1)
            },
        });
    }
    if periods.is_empty() {
        return Err(MermaidError::Empty);
    }
    let widest = periods
        .iter()
        .flat_map(|p| std::iter::once(&p.label).chain(p.events.iter()))
        .map(|t| text_width(t, 13.0) + 24.0)
        .fold(0.0, f32::max);
    let col = widest.clamp(130.0, 200.0);
    let gap = 12.0;
    let total_w = periods.len() as f32 * (col + gap) - gap;

    let mut scene = Scene::new("timeline");
    let mut y = 0.0;
    if let Some(t) = &title {
        scene.label(0.0, 0.0, total_w, 26.0, t, 17.0, 700, "text");
        scene.title = Some(t.clone());
        y = 40.0;
    }
    // Section bands.
    let has_sections = periods.iter().any(|p| p.section.is_some());
    if has_sections {
        let mut i = 0;
        while i < periods.len() {
            let sec = periods[i].section;
            let mut j = i;
            while j + 1 < periods.len() && periods[j + 1].section == sec {
                j += 1;
            }
            if let Some(si) = sec {
                let x = i as f32 * (col + gap);
                let w = (j - i + 1) as f32 * (col + gap) - gap;
                scene.path(
                    rect(x, y, w, 30.0, 6.0),
                    Some(SERIES[si % SERIES.len()]),
                    None,
                    0.0,
                    false,
                );
                scene.label(
                    x + 6.0,
                    y + 6.0,
                    w - 12.0,
                    18.0,
                    &sections[si],
                    13.0,
                    700,
                    "onSeries",
                );
            }
            i = j + 1;
        }
        y += 42.0;
    }
    // The axis behind the period cards.
    let head_h = 34.0;
    scene.path(
        format!("M0 {}H{}", n(y + head_h / 2.0), n(total_w)),
        None,
        Some("edge"),
        2.0,
        false,
    );
    for (i, p) in periods.iter().enumerate() {
        let x = i as f32 * (col + gap);
        let color = SERIES[p.section.unwrap_or(i) % SERIES.len()];
        scene.path(rect(x, y, col, head_h, 8.0), Some(color), None, 0.0, false);
        scene.label(
            x + 6.0,
            y + 8.0,
            col - 12.0,
            18.0,
            &p.label,
            14.0,
            700,
            "onSeries",
        );
        let mut ey = y + head_h + 14.0;
        if !p.events.is_empty() {
            scene.path(
                format!("M{} {}V{}", n(x + col / 2.0), n(y + head_h), n(ey)),
                None,
                Some(color),
                1.6,
                false,
            );
        }
        for e in &p.events {
            let lines = wrap(e, 13.0, col - 20.0);
            let (_, th) = block_size(&lines, 13.0);
            let h = th + 16.0;
            scene.path(rect(x, ey, col, h, 8.0), Some("node"), Some(color), 1.4, false);
            scene.label(
                x + 8.0,
                ey + 8.0,
                col - 16.0,
                th,
                &lines.join("\n"),
                13.0,
                400,
                "text",
            );
            ey += h + 8.0;
        }
    }
    scene.fit(8.0);
    Ok(scene)
}

// ------------------------------------------------------ quadrantChart

pub fn quadrant(src: &str) -> Result<Scene, MermaidError> {
    let mut title = None;
    let mut x_axis: (String, String) = Default::default();
    let mut y_axis: (String, String) = Default::default();
    let mut quads: [String; 4] = Default::default();
    let mut points: Vec<(String, f32, f32)> = Vec::new();
    let mut lines = statements(src);
    let _header = lines.next();
    let split_axis = |rest: &str| -> (String, String) {
        match rest.split_once("-->") {
            Some((a, b)) => (unquote(a), unquote(b)),
            None => (unquote(rest), String::new()),
        }
    };
    for line in lines {
        let s = line.trim();
        if s.is_empty() || s.starts_with("%%") {
            continue;
        }
        if let Some(t) = s.strip_prefix("title ") {
            title = Some(unquote(t));
        } else if let Some(r) = s.strip_prefix("x-axis ") {
            x_axis = split_axis(r);
        } else if let Some(r) = s.strip_prefix("y-axis ") {
            y_axis = split_axis(r);
        } else if let Some(r) = s.strip_prefix("quadrant-") {
            if let Some((k, text)) = r.split_once(char::is_whitespace) {
                if let Ok(k) = k.parse::<usize>() {
                    if (1..=4).contains(&k) {
                        quads[k - 1] = unquote(text);
                    }
                }
            }
        } else if let Some((name, rest)) = s.split_once(':') {
            let rest = rest.trim();
            if let (Some(a), Some(b)) = (rest.find('['), rest.find(']')) {
                let nums: Vec<f32> = rest[a + 1..b]
                    .split(',')
                    .filter_map(|v| v.trim().parse::<f32>().ok())
                    .collect();
                if nums.len() == 2 {
                    let name = unquote(name.split(":::").next().unwrap_or(name));
                    points.push((name, nums[0].clamp(0.0, 1.0), nums[1].clamp(0.0, 1.0)));
                }
            }
        }
    }
    if points.is_empty() && quads.iter().all(String::is_empty) {
        return Err(MermaidError::Empty);
    }
    let mut scene = Scene::new("quadrant");
    let size = 420.0f32;
    let left = 130.0f32;
    let mut top = 0.0;
    if let Some(t) = &title {
        scene.label(0.0, 0.0, left + size, 26.0, t, 17.0, 700, "text");
        scene.title = Some(t.clone());
        top = 40.0;
    }
    let (px, py) = (left, top);
    let half = size / 2.0;
    // Quadrant 1 is top right, then counter-clockwise.
    let cells = [
        (px + half, py, "node"),
        (px, py, "cluster"),
        (px, py + half, "node"),
        (px + half, py + half, "cluster"),
    ];
    for (i, (x, y, fill)) in cells.iter().enumerate() {
        scene.path(
            rect(*x, *y, half, half, 0.0),
            Some(fill),
            Some("clusterBorder"),
            1.2,
            false,
        );
        if !quads[i].is_empty() {
            scene.label(
                *x + 8.0,
                *y + 8.0,
                half - 16.0,
                18.0,
                &quads[i],
                13.0,
                700,
                "muted",
            );
        }
    }
    // Axis texts.
    let low_high = |scene: &mut Scene, text: &str, x: f32, y: f32, w: f32, align: &'static str| {
        if !text.is_empty() {
            let lines = wrap(text, 12.0, w);
            let (_, h) = block_size(&lines, 12.0);
            scene.label_aligned(x, y, w, h, &lines.join("\n"), 12.0, 600, "muted", align);
        }
    };
    low_high(
        &mut scene,
        &x_axis.0,
        px + 4.0,
        py + size + 8.0,
        half - 8.0,
        "center",
    );
    low_high(
        &mut scene,
        &x_axis.1,
        px + half + 4.0,
        py + size + 8.0,
        half - 8.0,
        "center",
    );
    low_high(
        &mut scene,
        &y_axis.0,
        0.0,
        py + size - 36.0,
        left - 12.0,
        "center",
    );
    low_high(&mut scene, &y_axis.1, 0.0, py + 4.0, left - 12.0, "center");
    // Points.
    for (i, (name, x, y)) in points.iter().enumerate() {
        let cx = px + x * size;
        let cy = py + (1.0 - y) * size;
        scene.path(
            circle(cx, cy, 7.0),
            Some(SERIES[i % SERIES.len()]),
            Some("bg"),
            1.5,
            false,
        );
        let w = text_width(name, 12.0) + 6.0;
        let flip = cx + w + 14.0 > px + size;
        scene.label_aligned(
            if flip { cx - 12.0 - w } else { cx + 12.0 },
            cy - 9.0,
            w,
            18.0,
            name,
            12.0,
            500,
            "text",
            if flip { "end" } else { "start" },
        );
    }
    scene.fit(8.0);
    Ok(scene)
}

// ---------------------------------------------------------- xychart

struct XySeries {
    name: String,
    bar: bool,
    values: Vec<f64>,
}

fn values_in(rest: &str) -> Vec<String> {
    match (rest.find('['), rest.rfind(']')) {
        (Some(a), Some(b)) if b > a => rest[a + 1..b].split(',').map(unquote).collect(),
        _ => Vec::new(),
    }
}

fn nice_step(raw: f64) -> f64 {
    if raw <= 0.0 || !raw.is_finite() {
        return 1.0;
    }
    let pow = 10f64.powf(raw.log10().floor());
    let f = raw / pow;
    let m = if f <= 1.0 {
        1.0
    } else if f <= 2.0 {
        2.0
    } else if f <= 5.0 {
        5.0
    } else {
        10.0
    };
    m * pow
}

pub fn xychart(src: &str) -> Result<Scene, MermaidError> {
    let mut title = None;
    let mut x_title = String::new();
    let mut y_title = String::new();
    let mut cats: Vec<String> = Vec::new();
    let mut x_range: Option<(f64, f64)> = None;
    let mut y_range: Option<(f64, f64)> = None;
    let mut series: Vec<XySeries> = Vec::new();
    let mut lines = statements(src);
    let _header = lines.next();
    for line in lines {
        let s = line.trim();
        if s.is_empty() || s.starts_with("%%") {
            continue;
        }
        if let Some(t) = s.strip_prefix("title ") {
            title = Some(unquote(t));
        } else if let Some(r) = s.strip_prefix("x-axis") {
            let r = r.trim();
            if r.contains('[') {
                cats = values_in(r);
                if let Some(q) = r.find('[') {
                    x_title = unquote(&r[..q]);
                }
            } else if let Some((a, b)) = r.split_once("-->") {
                // `"title" 0 --> 10`
                let (head, lo) = match a.trim().rsplit_once(char::is_whitespace) {
                    Some((h, l)) => (h, l),
                    None => ("", a.trim()),
                };
                if let (Ok(lo), Ok(hi)) = (lo.trim().parse::<f64>(), b.trim().parse::<f64>()) {
                    x_range = Some((lo, hi));
                    x_title = unquote(head);
                }
            } else {
                x_title = unquote(r);
            }
        } else if let Some(r) = s.strip_prefix("y-axis") {
            let r = r.trim();
            if let Some((a, b)) = r.split_once("-->") {
                let (head, lo) = match a.trim().rsplit_once(char::is_whitespace) {
                    Some((h, l)) => (h, l),
                    None => ("", a.trim()),
                };
                if let (Ok(lo), Ok(hi)) = (lo.trim().parse::<f64>(), b.trim().parse::<f64>()) {
                    y_range = Some((lo, hi));
                    y_title = unquote(head);
                }
            } else {
                y_title = unquote(r);
            }
        } else if s.starts_with("bar") || s.starts_with("line") {
            let values: Vec<f64> = values_in(s).iter().filter_map(|v| v.parse().ok()).collect();
            if !values.is_empty() {
                let name = s
                    .find('[')
                    .map(|q| unquote(s[..q].trim_start_matches("bar").trim_start_matches("line")))
                    .unwrap_or_default();
                series.push(XySeries {
                    name,
                    bar: s.starts_with("bar"),
                    values,
                });
            }
        }
    }
    if series.is_empty() {
        return Err(MermaidError::Empty);
    }
    let count = series.iter().map(|s| s.values.len()).max().unwrap_or(0);
    if cats.is_empty() {
        cats = match x_range {
            Some((lo, hi)) if count > 1 => (0..count)
                .map(|i| number(lo + (hi - lo) * i as f64 / (count - 1) as f64))
                .collect(),
            _ => (1..=count).map(|i| i.to_string()).collect(),
        };
    }
    let slots = cats.len().max(count).max(1);

    let (mut lo, mut hi) = y_range.unwrap_or_else(|| {
        let all = series.iter().flat_map(|s| s.values.iter().copied());
        let (mn, mx) = all.fold((f64::MAX, f64::MIN), |a, v| (a.0.min(v), a.1.max(v)));
        (mn.min(0.0), mx)
    });
    if hi <= lo {
        hi = lo + 1.0;
    }
    let step = nice_step((hi - lo) / 5.0);
    if y_range.is_none() {
        lo = (lo / step).floor() * step;
        hi = (hi / step).ceil() * step;
    }

    let slot_w = 64.0f32.max(380.0 / slots as f32).min(110.0);
    let plot_w = slot_w * slots as f32;
    let plot_h = 280.0f32;
    let left = 56.0f32;
    let mut scene = Scene::new("xychart");
    let mut top = 0.0;
    if let Some(t) = &title {
        scene.label(0.0, 0.0, left + plot_w, 26.0, t, 17.0, 700, "text");
        scene.title = Some(t.clone());
        top = 40.0;
    }
    if !y_title.is_empty() {
        scene.label_aligned(
            0.0,
            top,
            left + plot_w,
            16.0,
            &y_title,
            12.0,
            600,
            "muted",
            "start",
        );
        top += 22.0;
    }
    let (px, py) = (left, top + 6.0);
    let ypos = |v: f64| py + plot_h - ((v - lo) / (hi - lo)) as f32 * plot_h;
    // Grid and y labels.
    let mut t = (lo / step).ceil() * step;
    while t <= hi + step * 1e-6 {
        let y = ypos(t);
        scene.path(
            format!("M{} {}H{}", n(px), n(y), n(px + plot_w)),
            None,
            Some("clusterBorder"),
            1.0,
            false,
        );
        scene.label_aligned(
            0.0,
            y - 8.0,
            left - 8.0,
            16.0,
            &number(t),
            11.0,
            400,
            "muted",
            "end",
        );
        t += step;
    }
    scene.path(
        format!("M{} {}V{}", n(px), n(py), n(py + plot_h)),
        None,
        Some("edge"),
        1.4,
        false,
    );
    scene.path(
        format!("M{} {}H{}", n(px), n(ypos(lo.max(0.0).min(hi))), n(px + plot_w)),
        None,
        Some("edge"),
        1.4,
        false,
    );
    // Series.
    let bars: Vec<usize> = (0..series.len()).filter(|&i| series[i].bar).collect();
    let base = ypos(0.0f64.clamp(lo, hi));
    for (si, s) in series.iter().enumerate() {
        let color = SERIES[si % SERIES.len()];
        if s.bar {
            let k = bars.iter().position(|&b| b == si).unwrap_or(0);
            let group = slot_w * 0.7;
            let bw = group / bars.len() as f32;
            for (i, v) in s.values.iter().enumerate() {
                let x = px + slot_w * i as f32 + (slot_w - group) / 2.0 + bw * k as f32;
                let y = ypos(*v);
                let (a, b) = if y < base { (y, base) } else { (base, y) };
                scene.path(
                    rect(x + 1.0, a, bw - 2.0, (b - a).max(1.0), 3.0),
                    Some(color),
                    None,
                    0.0,
                    false,
                );
            }
        } else {
            let pts: Vec<(f32, f32)> = s
                .values
                .iter()
                .enumerate()
                .map(|(i, v)| (px + slot_w * (i as f32 + 0.5), ypos(*v)))
                .collect();
            if pts.len() > 1 {
                scene.path(polyline(&pts), None, Some(color), 2.4, false);
            }
            for (x, y) in pts {
                scene.path(circle(x, y, 3.6), Some(color), Some("bg"), 1.2, false);
            }
        }
    }
    // Categories, x title and the legend.
    for (i, c) in cats.iter().enumerate() {
        scene.label(
            px + slot_w * i as f32,
            py + plot_h + 6.0,
            slot_w,
            16.0,
            c,
            12.0,
            400,
            "muted",
        );
    }
    let mut y = py + plot_h + 28.0;
    if !x_title.is_empty() {
        scene.label(px, y, plot_w, 16.0, &x_title, 12.0, 600, "muted");
        y += 22.0;
    }
    if series.len() > 1 {
        let mut x = px;
        for (si, s) in series.iter().enumerate() {
            let kind = if s.bar { "▮" } else { "—" };
            let name = if s.name.is_empty() {
                format!("{kind} {}", if s.bar { "Bar" } else { "Line" })
            } else {
                format!("{kind} {}", s.name)
            };
            let w = text_width(&name, 12.0) + 14.0;
            scene.label_aligned(
                x,
                y,
                w,
                16.0,
                &name,
                12.0,
                600,
                SERIES[si % SERIES.len()],
                "start",
            );
            x += w + 10.0;
        }
    }
    scene.fit(8.0);
    Ok(scene)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timeline_groups_events_by_period() {
        let s = timeline("timeline\n title History\n section 2002-2004\n 2002 : LinkedIn\n 2004 : Facebook : Google\n section Later\n 2005 : YouTube\n").unwrap();
        assert_eq!(s.title.as_deref(), Some("History"));
        let text: Vec<&str> = s.labels.iter().map(|l| l.text.as_str()).collect();
        for t in ["2002", "LinkedIn", "Facebook", "Google", "YouTube", "Later"] {
            assert!(text.contains(&t), "{t} in {text:?}");
        }
    }

    #[test]
    fn timeline_continuation_lines_and_arabic() {
        let s = timeline("timeline\n ٢٠٢٤ : بداية\n : مرحلة ثانية\n").unwrap();
        assert!(s.labels.iter().any(|l| l.text == "مرحلة ثانية" && l.dir == "rtl"));
    }

    #[test]
    fn quadrant_places_points_by_value() {
        let s = quadrant("quadrantChart\n title T\n x-axis Low --> High\n y-axis Cold --> Hot\n quadrant-1 Q1\n A: [0.9, 0.9]\n B: [0.1, 0.1]\n").unwrap();
        let a = s.labels.iter().find(|l| l.text == "A").unwrap();
        let b = s.labels.iter().find(|l| l.text == "B").unwrap();
        assert!(a.x > b.x, "high x is to the right");
        assert!(a.y < b.y, "high y is up");
        assert!(s.labels.iter().any(|l| l.text == "Q1"));
    }

    #[test]
    fn xychart_draws_bars_and_lines() {
        let s = xychart("xychart-beta\n title \"Sales\"\n x-axis [jan, feb, mar]\n y-axis \"Revenue\" 0 --> 10\n bar [5, 6, 7.5]\n line [5, 6, 7.5]\n").unwrap();
        assert!(s.labels.iter().any(|l| l.text == "feb"));
        assert!(s.labels.iter().any(|l| l.text == "10"));
        assert!(s.shapes.len() > 8);
    }

    #[test]
    fn xychart_numeric_axis_and_empty() {
        let s = xychart("xychart-beta\n x-axis \"x\" 0 --> 10\n line [1, 5, 3]\n").unwrap();
        assert!(s.labels.iter().any(|l| l.text == "5"));
        assert_eq!(xychart("xychart-beta\n").unwrap_err(), MermaidError::Empty);
    }

    #[test]
    fn nice_steps() {
        assert_eq!(nice_step(3.0), 5.0);
        assert_eq!(nice_step(0.12), 0.2);
        assert_eq!(nice_step(1200.0), 2000.0);
    }
}
