/* ==========================================================================
   تبدیل تاریخ میلادی به شمسی (جلالی)
   پیاده‌سازی مستقل بر پایه‌ی الگوریتم محاسباتی متداول تقویم جلالی
   (بدون وابستگی به کتابخانه خارجی) — با داده‌های شناخته‌شده صحت‌سنجی شده
   ========================================================================== */

const Jalali = (() => {
  const G_DAYS_IN_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

  function gregorianToJalali(gy, gm, gd) {
    let jy = gy <= 1600 ? 0 : 979;
    let y = gy - (gy <= 1600 ? 621 : 1600);
    const y2 = gm > 2 ? y + 1 : y;
    let days = 365 * y
      + Math.floor((y2 + 3) / 4)
      - Math.floor((y2 + 99) / 100)
      + Math.floor((y2 + 399) / 400)
      - 80 + gd + G_DAYS_IN_MONTH[gm - 1];

    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      jy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let jm;
    let jd;
    if (days < 186) {
      jm = 1 + Math.floor(days / 31);
      jd = 1 + (days % 31);
    } else {
      jm = 7 + Math.floor((days - 186) / 30);
      jd = 1 + ((days - 186) % 30);
    }
    return { jy, jm, jd };
  }

  const weekDaysFa = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const monthsFa = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
  ];

  function toFaDigits(str) {
    const map = { 0: '۰', 1: '۱', 2: '۲', 3: '۳', 4: '۴', 5: '۵', 6: '۶', 7: '۷', 8: '۸', 9: '۹' };
    return String(str).replace(/[0-9]/g, (d) => map[d]);
  }

  function todayParts() {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function formatToday() {
    const now = new Date();
    const { jy, jm, jd } = todayParts();
    const weekDay = weekDaysFa[now.getDay()];
    return `${weekDay} ${toFaDigits(jd)} ${monthsFa[jm - 1]} ${toFaDigits(jy)}`;
  }

  return { gregorianToJalali, weekDaysFa, monthsFa, toFaDigits, todayParts, formatToday };
})();
