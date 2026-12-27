// غلاف يمرّر أخطاء الدوال async لمعالج الأخطاء العام بدل ما الطلب يعلّق
export const ah = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
