const dayjs = require('dayjs');
const dayjsUtc = require('dayjs/plugin/utc');
const dayjsTimezone = require('dayjs/plugin/timezone');
dayjs.extend(dayjsUtc);
dayjs.extend(dayjsTimezone);

// Múi giờ Việt Nam (UTC+7)
const VN_TZ = 'Asia/Ho_Chi_Minh';

/**
 * Tính khoảng [đầu ngày, cuối ngày] theo giờ VN cho 1 mốc thời gian bất kỳ,
 * trả về Date (instant UTC) để dùng cho query DB.
 * - Nếu `date` rỗng: dùng "hôm nay" theo giờ VN.
 * - Nếu `date` chỉ là 'YYYY-MM-DD': hiểu đúng ngày đó theo giờ VN.
 * - Nếu `date` là ISO/dayjs (dù đã bị lệch -7 do gửi dạng UTC): vẫn ra đúng ngày VN
 *   vì ta làm việc trên cùng một mốc thời gian, chỉ đổi cách biểu diễn sang VN.
 */
const getVnDayRange = (date) => {
    let base;
    if (!date) {
        base = dayjs().tz(VN_TZ);
    } else if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        base = dayjs.tz(date, VN_TZ);
    } else {
        base = dayjs(date).tz(VN_TZ);
    }
    const start = base.startOf('day'); // 00:00:00.000 giờ VN
    const end = base.endOf('day');     // 23:59:59.999 giờ VN
    return { start: start.toDate(), end: end.toDate(), label: start.format('YYYY-MM-DD') };
};

/**
 * Tính khoảng [đầu tháng, cuối tháng] theo giờ VN cho 1 mốc thời gian bất kỳ.
 * Xử lý lệch múi giờ giống getVnDayRange.
 */
const getVnMonthRange = (date) => {
    let base;
    if (!date) {
        base = dayjs().tz(VN_TZ);
    } else if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        base = dayjs.tz(date, VN_TZ);
    } else {
        base = dayjs(date).tz(VN_TZ);
    }
    const start = base.startOf('month'); // 00:00:00.000 ngày 1, giờ VN
    const end = base.endOf('month');     // 23:59:59.999 ngày cuối tháng, giờ VN
    return { start: start.toDate(), end: end.toDate(), label: start.format('YYYY-MM') };
};

module.exports = {
    getVnDayRange,
    getVnMonthRange
}