import React, { useState, useEffect, useCallback } from "react";

// ---- Config ----
const ROOMS = [
  { id: "r1", name: "غرفة النخيل", capacity: 8 },
  { id: "r2", name: "غرفة الصقر", capacity: 12 },
  { id: "r3", name: "غرفة اللؤلؤة", capacity: 20 },
];

const DAY_START = 8; // 8am
const DAY_END = 18; // 6pm
const SLOT_MIN = 30; // half-hour grid

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const fromMinutes = (mins) => {
  const h = Math.floor(mins / 60).toString().padStart(2, "0");
  const m = (mins % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
};
const todayStr = () => new Date().toISOString().slice(0, 10);

const SLOTS = [];
for (let t = DAY_START * 60; t < DAY_END * 60; t += SLOT_MIN) SLOTS.push(t);

export default function App() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr());
  const [name, setName] = useState("");
  const [room, setRoom] = useState(ROOMS[0].id);
  const [start, setStart] = useState("09:00");
  const [duration, setDuration] = useState(60);
  const [attendees, setAttendees] = useState(4);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [lastSync, setLastSync] = useState(null);

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true);
    try {
      const res = await window.storage.get("bookings", true);
      setBookings(res ? JSON.parse(res.value) : []);
      setLastSync(new Date());
    } catch (e) {
      if (!silent) setBookings([]);
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
    const interval = setInterval(() => load(true), 12000); // silent auto-refresh every 12s
    return () => clearInterval(interval);
  }, [load]);

  const save = async (next) => {
    setBookings(next);
    try {
      await window.storage.set("bookings", JSON.stringify(next), true);
    } catch (e) {
      setError("تعذر الحفظ، حاول مرة أخرى");
    }
  };

  const dayBookings = (roomId) =>
    bookings
      .filter((b) => b.room === roomId && b.date === date)
      .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

  const handleBook = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("يرجى كتابة الاسم");
    const startMin = toMinutes(start);
    const endMin = startMin + Number(duration);
    if (startMin < DAY_START * 60 || endMin > DAY_END * 60) {
      return setError(`مواعيد الاجتماعات من ${DAY_START}:00 إلى ${DAY_END}:00 فقط`);
    }
    const roomInfo = ROOMS.find((r) => r.id === room);
    if (Number(attendees) > roomInfo.capacity) {
      return setError(`${roomInfo.name} تتسع لـ ${roomInfo.capacity} أشخاص كحد أقصى`);
    }
    const clash = bookings.find(
      (b) =>
        b.room === room &&
        b.date === date &&
        overlaps(startMin, endMin, toMinutes(b.start), toMinutes(b.end))
    );
    if (clash) {
      return setError(
        `الغرفة محجوزة في هذا الوقت من ${clash.start} إلى ${clash.end} باسم ${clash.name}. جرّب وقت آخر أو غرفة أخرى`
      );
    }
    const newBooking = {
      id: Date.now().toString(),
      name: name.trim(),
      room,
      date,
      start,
      end: fromMinutes(endMin),
      attendees: Number(attendees),
    };
    await save([...bookings, newBooking]);
    setToast("تم تأكيد الحجز ✓");
    setTimeout(() => setToast(""), 2500);
    setName("");
  };

  const cancelBooking = async (id) => {
    await save(bookings.filter((b) => b.id !== id));
  };

  const suggestFreeRoom = () => {
    const startMin = toMinutes(start);
    const endMin = startMin + Number(duration);
    return ROOMS.find((r) => {
      if (r.capacity < Number(attendees)) return false;
      const clash = bookings.some(
        (b) =>
          b.room === r.id &&
          b.date === date &&
          overlaps(startMin, endMin, toMinutes(b.start), toMinutes(b.end))
      );
      return !clash;
    });
  };

  const suggestion = suggestFreeRoom();

  return (
    <div style={styles.page}>
      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(4px);} to {opacity:1; transform:translateY(0);} }
        * { box-sizing: border-box; }
        input, select, button { font-family: inherit; }
        ::selection { background: #F2B84B55; }
      `}</style>

      <div style={styles.header}>
        <div style={styles.headerInner}>
          <div>
            <div style={styles.eyebrow}>لوحة الحجوزات</div>
            <h1 style={styles.title}>غرف الاجتماعات</h1>
          </div>
          <div style={styles.dateBox}>
            <label style={styles.dateLabel}>اليوم</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={styles.dateInput}
            />
            {lastSync && (
              <div style={styles.syncNote}>
                <span style={styles.syncDot} /> يتحدث تلقائياً · آخر تحديث{" "}
                {lastSync.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={styles.body}>
        {/* Board */}
        <div style={styles.board}>
          {ROOMS.map((r) => (
            <div key={r.id} style={styles.roomCol}>
              <div style={styles.roomHead}>
                <div style={styles.roomName}>{r.name}</div>
                <div style={styles.roomCap}>يتسع لـ {r.capacity}</div>
              </div>
              <div style={styles.timeline}>
                {SLOTS.map((t) => {
                  const b = dayBookings(r.id).find(
                    (bk) => toMinutes(bk.start) <= t && t < toMinutes(bk.end)
                  );
                  const isStart = b && toMinutes(b.start) === t;
                  return (
                    <div
                      key={t}
                      style={{
                        ...styles.slotRow,
                        background: b ? "#2A2118" : "transparent",
                        borderColor: b ? "#F2B84B33" : "#ffffff10",
                      }}
                    >
                      <span style={styles.slotTime}>{fromMinutes(t)}</span>
                      {isStart ? (
                        <div style={styles.bookedChip}>
                          <span style={styles.bookedName}>{b.name}</span>
                          <span style={styles.bookedRange}>
                            {b.start}–{b.end} · {b.attendees} أشخاص
                          </span>
                          <button
                            onClick={() => cancelBooking(b.id)}
                            style={styles.cancelBtn}
                            title="إلغاء الحجز"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : !b ? (
                        <span style={styles.freeLabel}>متاح</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {loading && <div style={styles.loadingOverlay}>جاري التحميل…</div>}
        </div>

        {/* Booking form */}
        <form onSubmit={handleBook} style={styles.form}>
          <div style={styles.formTitle}>احجز موعدك</div>

          <label style={styles.label}>الاسم</label>
          <input
            style={styles.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اكتب اسمك"
          />

          <label style={styles.label}>الغرفة</label>
          <select style={styles.input} value={room} onChange={(e) => setRoom(e.target.value)}>
            {ROOMS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (يتسع لـ {r.capacity})
              </option>
            ))}
          </select>

          <div style={styles.row2}>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>وقت البداية</label>
              <input
                type="time"
                style={styles.input}
                value={start}
                onChange={(e) => setStart(e.target.value)}
                step={SLOT_MIN * 60}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>المدة</label>
              <select
                style={styles.input}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              >
                <option value={30}>30 دقيقة</option>
                <option value={60}>ساعة</option>
                <option value={90}>ساعة ونصف</option>
                <option value={120}>ساعتين</option>
              </select>
            </div>
          </div>

          <label style={styles.label}>عدد الحضور</label>
          <input
            type="number"
            min={1}
            max={50}
            style={styles.input}
            value={attendees}
            onChange={(e) => setAttendees(e.target.value)}
          />

          {Number(attendees) > Math.max(...ROOMS.map((r) => r.capacity)) && (
            <div style={styles.warnBox}>
              عدد الحضور أكبر من سعة أي غرفة لدينا. قسّم الاجتماع لمجموعتين أو استخدم قاعة أكبر خارج هذه الغرف الثلاث.
            </div>
          )}

          {suggestion && suggestion.id !== room && (
            <div style={styles.hintBox}>
              {suggestion.name} متاحة بهذا التوقيت — جرّبها إن كانت الغرفة الحالية مزدحمة.
            </div>
          )}

          {error && <div style={styles.errorBox}>{error}</div>}
          {toast && <div style={styles.toastBox}>{toast}</div>}

          <button type="submit" style={styles.submitBtn}>
            تأكيد الحجز
          </button>
        </form>
      </div>

      <div style={styles.footerNote}>
        هذه البيانات مشتركة — أي شخص يفتح هذا الرابط يشوف نفس جدول الحجوزات ويقدر يضيف أو يلغي حجزه.
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#15130F",
    color: "#F4EFE4",
    fontFamily: "'Tajawal', 'Segoe UI', sans-serif",
    direction: "rtl",
    padding: "0 0 40px",
  },
  header: {
    borderBottom: "1px solid #ffffff14",
    padding: "28px 20px",
    background: "linear-gradient(180deg, #1C1911 0%, #15130F 100%)",
  },
  headerInner: {
    maxWidth: 1000,
    margin: "0 auto",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    flexWrap: "wrap",
    gap: 16,
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 2,
    color: "#F2B84B",
    marginBottom: 6,
    fontWeight: 700,
  },
  title: { fontSize: 30, fontWeight: 800, margin: 0, color: "#F4EFE4" },
  dateBox: { display: "flex", flexDirection: "column", gap: 4 },
  dateLabel: { fontSize: 12, color: "#B9B2A2" },
  syncNote: {
    display: "flex",
    alignItems: "center",
    gap: 5,
    fontSize: 10,
    color: "#8A8373",
    marginTop: 4,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    background: "#4BF288",
    display: "inline-block",
  },
  dateInput: {
    background: "#211D14",
    border: "1px solid #ffffff20",
    color: "#F4EFE4",
    borderRadius: 8,
    padding: "8px 10px",
    fontSize: 14,
  },
  body: {
    maxWidth: 1000,
    margin: "28px auto 0",
    padding: "0 20px",
    display: "grid",
    gridTemplateColumns: "1.6fr 1fr",
    gap: 24,
    alignItems: "start",
  },
  board: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 12,
    position: "relative",
  },
  roomCol: {
    background: "#1B1810",
    border: "1px solid #ffffff14",
    borderRadius: 12,
    overflow: "hidden",
  },
  roomHead: {
    padding: "12px 14px",
    borderBottom: "1px solid #ffffff14",
    background: "#211D14",
  },
  roomName: { fontWeight: 700, fontSize: 14 },
  roomCap: { fontSize: 11, color: "#B9B2A2", marginTop: 2 },
  timeline: { maxHeight: 480, overflowY: "auto" },
  slotRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "6px 10px",
    borderBottom: "1px solid",
    minHeight: 34,
    fontSize: 12,
  },
  slotTime: {
    fontFamily: "monospace",
    color: "#8A8373",
    width: 40,
    flexShrink: 0,
  },
  freeLabel: { color: "#5A5648", fontSize: 11 },
  bookedChip: {
    display: "flex",
    flexDirection: "column",
    animation: "fadeIn .2s ease",
    flex: 1,
    gap: 2,
  },
  bookedName: { fontWeight: 700, color: "#F2B84B", fontSize: 12 },
  bookedRange: { fontSize: 10, color: "#C9C2B2" },
  cancelBtn: {
    marginTop: 2,
    alignSelf: "flex-start",
    background: "transparent",
    border: "1px solid #F2666633",
    color: "#F28C8C",
    borderRadius: 6,
    fontSize: 10,
    padding: "2px 8px",
    cursor: "pointer",
  },
  loadingOverlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#15130Fcc",
    borderRadius: 12,
    fontSize: 13,
    color: "#B9B2A2",
  },
  form: {
    background: "#1B1810",
    border: "1px solid #ffffff14",
    borderRadius: 12,
    padding: 20,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    position: "sticky",
    top: 20,
  },
  formTitle: { fontSize: 16, fontWeight: 800, marginBottom: 6, color: "#F2B84B" },
  label: { fontSize: 12, color: "#B9B2A2", marginTop: 4 },
  input: {
    background: "#211D14",
    border: "1px solid #ffffff20",
    color: "#F4EFE4",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 14,
    width: "100%",
  },
  row2: { display: "flex", gap: 10 },
  errorBox: {
    background: "#3A1616",
    border: "1px solid #F2666644",
    color: "#F2A2A2",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 12,
    lineHeight: 1.6,
  },
  warnBox: {
    background: "#3A2E16",
    border: "1px solid #F2B84B44",
    color: "#F2CE8C",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 12,
    lineHeight: 1.6,
  },
  hintBox: {
    background: "#16302A",
    border: "1px solid #4BF2C544",
    color: "#8CF2D6",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 12,
    lineHeight: 1.6,
  },
  toastBox: {
    background: "#16302A",
    border: "1px solid #4BF28844",
    color: "#8CF2A6",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 13,
    fontWeight: 700,
    textAlign: "center",
  },
  submitBtn: {
    marginTop: 8,
    background: "#F2B84B",
    color: "#1B1810",
    fontWeight: 800,
    border: "none",
    borderRadius: 10,
    padding: "12px 16px",
    fontSize: 15,
    cursor: "pointer",
  },
  footerNote: {
    maxWidth: 1000,
    margin: "24px auto 0",
    padding: "0 20px",
    fontSize: 12,
    color: "#8A8373",
    textAlign: "center",
  },
};
