use crate::config::{AppLock, BlockedRange};
use chrono::{DateTime, Datelike, Local, Weekday};

fn weekday_abbr(w: Weekday) -> &'static str {
    match w {
        Weekday::Mon => "Mon",
        Weekday::Tue => "Tue",
        Weekday::Wed => "Wed",
        Weekday::Thu => "Thu",
        Weekday::Fri => "Fri",
        Weekday::Sat => "Sat",
        Weekday::Sun => "Sun",
    }
}

/// The blocked range active at `now` (weekday matches and `start <= HH:MM < end`),
/// if any. Depends only on `now`.
pub fn active_range<'a>(app: &'a AppLock, now: DateTime<Local>) -> Option<&'a BlockedRange> {
    let day = weekday_abbr(now.weekday());
    let hhmm = now.format("%H:%M").to_string();
    app.blocked.iter().find(|r| {
        r.days.iter().any(|d| d == day) && r.start.as_str() <= hhmm.as_str() && hhmm.as_str() < r.end.as_str()
    })
}

/// True iff `now` falls inside any blocked range.
pub fn is_blocked(app: &AppLock, now: DateTime<Local>) -> bool {
    active_range(app, now).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{AppLock, BlockedRange};
    use chrono::{Local, TimeZone};

    // Blocked 00:00-15:00 on weekdays. (2026-12-21 is a Monday; 2026-12-19 a Saturday.)
    fn weekday_app() -> AppLock {
        AppLock {
            id: "valorant".into(),
            name: "Valorant".into(),
            exe: "VALORANT-Win64-Shipping.exe".into(),
            reason: "work".into(),
            blocked: vec![BlockedRange {
                days: vec![
                    "Mon".into(),
                    "Tue".into(),
                    "Wed".into(),
                    "Thu".into(),
                    "Fri".into(),
                ],
                start: "00:00".into(),
                end: "15:00".into(),
            }],
        }
    }

    #[test]
    fn blocked_before_cutoff_weekday() {
        let now = Local.with_ymd_and_hms(2026, 12, 21, 14, 59, 0).unwrap(); // Mon
        assert!(is_blocked(&weekday_app(), now));
    }

    #[test]
    fn not_blocked_at_cutoff() {
        let now = Local.with_ymd_and_hms(2026, 12, 21, 15, 0, 0).unwrap(); // Mon 15:00
        assert!(!is_blocked(&weekday_app(), now));
    }

    #[test]
    fn not_blocked_on_weekend() {
        let now = Local.with_ymd_and_hms(2026, 12, 19, 10, 0, 0).unwrap(); // Sat
        assert!(!is_blocked(&weekday_app(), now));
    }

    #[test]
    fn blocked_depends_only_on_now_not_launch() {
        // A long-running app is "blocked" mid-window just as a freshly launched one is.
        let now = Local.with_ymd_and_hms(2026, 12, 21, 9, 0, 0).unwrap(); // Mon morning
        assert!(is_blocked(&weekday_app(), now));
    }
}
