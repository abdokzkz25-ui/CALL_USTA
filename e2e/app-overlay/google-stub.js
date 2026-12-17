// Stands in for the native Google account picker. The account comes from
// localStorage, so each test person can be somebody else.
module.exports = {
  GoogleSignin: {
    configure: () => {},
    hasPlayServices: async () => true,
    signIn: async () => {
      const account = localStorage.getItem('e2e.google');
      if (!account) return { type: 'cancelled', data: null };
      const idToken = btoa(unescape(encodeURIComponent(account))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return { type: 'success', data: { idToken } };
    },
    signOut: async () => null,
  },
  isSuccessResponse: (r) => r.type === 'success',
};
