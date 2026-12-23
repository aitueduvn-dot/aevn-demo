import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();

const options = { region: 'us-central1', maxInstances: 3 };
const fail = (code, message) => { throw new HttpsError(code, message); };

async function authorizedTarget(request) {
  if (!request.auth) fail('unauthenticated', 'Vui lòng đăng nhập lại.');
  const targetUid = request.data?.uid;
  if (typeof targetUid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(targetUid) || targetUid === request.auth.uid) {
    fail('invalid-argument', 'Hãy chọn một tài khoản Admin khác.');
  }

  const auth = getAuth();
  const token = request.rawRequest.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  let actor;
  try {
    actor = await auth.verifyIdToken(token, true);
  } catch {
    fail('unauthenticated', 'Phiên đăng nhập đã hết hạn.');
  }
  const age = Date.now() / 1000 - actor.auth_time;
  if (actor.uid !== request.auth.uid || !Number.isFinite(age) || age > 300) {
    fail('failed-precondition', 'Vui lòng xác nhận lại mật khẩu của bạn.');
  }

  const db = getFirestore();
  const owners = db.collection('aevnV1Shared').doc('v1').collection('owners');
  const targetRef = owners.doc(targetUid);
  const [caller, target] = await db.getAll(owners.doc(actor.uid), targetRef);
  if (!caller.exists || caller.data().locked === true || (caller.data().level ?? 1) !== 1) {
    fail('permission-denied', 'Chức năng này dành cho Admin cấp 1.');
  }
  if (!target.exists || ![1, 2].includes(target.data().level ?? 1)) {
    fail('not-found', 'Không tìm thấy tài khoản Admin.');
  }
  return { auth, targetRef, targetUid };
}

export const setAdminPassword = onCall(options, async request => {
  const { auth, targetUid } = await authorizedTarget(request);
  const password = request.data.password;
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    fail('invalid-argument', 'Mật khẩu mới cần từ 6 đến 128 ký tự.');
  }
  try {
    await auth.updateUser(targetUid, { password });
  } catch (error) {
    if (error.code === 'auth/user-not-found') fail('not-found', 'Không tìm thấy tài khoản Admin.');
    if (['auth/invalid-password', 'auth/password-does-not-meet-requirements'].includes(error.code)) {
      fail('invalid-argument', 'Mật khẩu mới chưa đáp ứng yêu cầu bảo mật.');
    }
    fail('internal', 'Chưa đặt được mật khẩu.');
  }
  return { changed: true };
});

export const deleteAdminAccount = onCall(options, async request => {
  const { auth, targetRef, targetUid } = await authorizedTarget(request);
  // Keep the role document until Auth deletion succeeds so an incomplete operation is retryable.
  try {
    await auth.deleteUser(targetUid);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') fail('internal', 'Chưa xóa được tài khoản đăng nhập.');
  }
  await targetRef.delete();
  return { deleted: true };
});
