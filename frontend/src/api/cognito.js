// Cognito auth — sign-up / sign-in / email verification (OTP) / forgot
// password, via amazon-cognito-identity-js (no Amplify needed).
//
// Pool + client IDs are PUBLIC identifiers (safe to ship in the bundle);
// there is no secret here. Cognito sends the email verification code
// (OTP) on sign-up using its own email, so no SMTP setup is needed.
import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
} from 'amazon-cognito-identity-js';

export const COGNITO_USER_POOL_ID = 'us-east-1_U9RlxiPTG';
export const COGNITO_CLIENT_ID = '1khub7gmslt5skjlarcm4bo511';

const pool = new CognitoUserPool({
  UserPoolId: COGNITO_USER_POOL_ID,
  ClientId: COGNITO_CLIENT_ID,
});

function getUser(email) {
  return new CognitoUser({ Username: email.toLowerCase(), Pool: pool });
}

function currentUser() {
  return pool.getCurrentUser();
}

// Phone must be E.164 for Cognito. A 10-digit Indian number gets +91.
export function toE164Phone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return null;
  if (String(phone).trim().startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

// Sign up. Cognito emails a 6-digit verification code (OTP).
export function signUp({ email, password, fullName, phone }) {
  const attributes = [new CognitoUserAttribute({ Name: 'name', Value: fullName || email })];
  const e164 = toE164Phone(phone);
  if (e164) attributes.push(new CognitoUserAttribute({ Name: 'phone_number', Value: e164 }));
  return new Promise((resolve, reject) => {
    pool.signUp(email.toLowerCase(), password, attributes, null, (err, result) => {
      if (err) return reject(err);
      resolve({ user: result.user, userConfirmed: result.userConfirmed });
    });
  });
}

export function confirmSignUp(email, code) {
  return new Promise((resolve, reject) => {
    getUser(email).confirmRegistration(code.trim(), true, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

export function resendConfirmationCode(email) {
  return new Promise((resolve, reject) => {
    getUser(email).resendConfirmationCode((err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

// Sign in. Resolves with { session } on success, or with
// { challenge: 'NEW_PASSWORD_REQUIRED', completeNewPassword } when the
// account was created with a temporary password (migrated users) — the
// caller shows a new-password form and calls completeNewPassword.
export function signIn(email, password) {
  const user = getUser(email);
  const details = new AuthenticationDetails({ Username: email.toLowerCase(), Password: password });
  return new Promise((resolve, reject) => {
    user.authenticateUser(details, {
      onSuccess: (session) => resolve({ session, user }),
      onFailure: (err) => reject(err),
      newPasswordRequired: () => {
        resolve({
          challenge: 'NEW_PASSWORD_REQUIRED',
          user,
          completeNewPassword: (newPassword) =>
            new Promise((res, rej) => {
              user.completeNewPasswordChallenge(newPassword, {}, {
                onSuccess: (session) => res({ session, user }),
                onFailure: (err) => rej(err),
              });
            }),
        });
      },
    });
  });
}

export function signOut() {
  const user = currentUser();
  if (user) user.signOut();
}

// Current session (refreshes the tokens if they expired). Resolves with
// the Cognito session, or null when there is no signed-in user.
export function getSession() {
  const user = currentUser();
  if (!user) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    user.getSession((err, session) => {
      if (err) return reject(err);
      if (!session || !session.isValid()) return resolve(null);
      resolve(session);
    });
  });
}

// The current Cognito ID token (JWT) to send as the Bearer token.
// Refreshes the session first when the token is expired.
export async function getIdToken() {
  const session = await getSession();
  if (!session) return null;
  return session.getIdToken().getJwtToken();
}

export function forgotPassword(email) {
  return new Promise((resolve, reject) => {
    getUser(email).forgotPassword({
      onSuccess: (data) => resolve(data),
      onFailure: (err) => reject(err),
      inputVerificationCode: (data) => resolve(data),
    });
  });
}

export function confirmForgotPassword(email, code, newPassword) {
  return new Promise((resolve, reject) => {
    getUser(email).confirmPassword(code.trim(), newPassword, {
      onSuccess: () => resolve(true),
      onFailure: (err) => reject(err),
    });
  });
}

export { pool };
