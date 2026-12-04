import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
<<<<<<< Updated upstream
import { doc, getDoc } from "firebase/firestore";
=======
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import { fullName } from "../lib/format";
>>>>>>> Stashed changes
import { auth, db } from "../firebase";

const AuthContext = createContext(null);
const ALLOWED_DOMAIN = "@sju.edu";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
<<<<<<< Updated upstream
  const [profile, setProfile] = useState(null); // the users/{uid} doc from Firestore
  const [loading, setLoading] = useState(true); // true until Firebase reports the first auth state

  useEffect(() => {
=======
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSiteAdmin, setIsSiteAdmin] = useState(false);
  const [siteAdminRole, setSiteAdminRole] = useState(null);

  useEffect(() => {
    let active = true;
    let requestId = 0;

>>>>>>> Stashed changes
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);

<<<<<<< Updated upstream
      // Only @sju.edu accounts are allowed in
      if (firebaseUser && !firebaseUser.email?.toLowerCase().endsWith(ALLOWED_DOMAIN)) {
        await firebaseSignOut(auth);
=======
      // Only @sju.edu accounts are allowed in.
      if (
        firebaseUser &&
        !firebaseUser.email?.toLowerCase().endsWith(ALLOWED_DOMAIN)
      ) {
        try {
          await firebaseSignOut(auth);
        } catch (err) {
          console.error("Couldn't sign out account:", err);
        }
>>>>>>> Stashed changes
        firebaseUser = null;
      }

      // These are reset for every authentication event.
      let userDoc = null;
      let adminRole = null;

      if (firebaseUser) {
        try {
<<<<<<< Updated upstream
          const snap = await getDoc(doc(db, "users", firebaseUser.uid));
          userDoc = snap.exists() ? snap.data() : null;
=======
          // Sign-up stores users/{username}, not users/{uid}.
          const snap = await getDocs(
            query(
              collection(db, "users"),
              where("uid", "==", firebaseUser.uid),
              limit(1),
            ),
          );

          userDoc = snap.empty
            ? null
            : { ...snap.docs[0].data(), username: snap.docs[0].id };
>>>>>>> Stashed changes
        } catch (err) {
          console.error("Couldn't load user profile:", err);
        }

        try {
          const adminSnap = await getDoc(
            doc(db, "siteAdmins", firebaseUser.uid),
          );

          if (adminSnap.exists()) {
            adminRole = adminSnap.data().role;
          }
        } catch (err) {
          console.error("Couldn't load site admin status:", err);
        }
      }

<<<<<<< Updated upstream
=======
      // Ignore profile fetches that finish after a logout or new auth event.
      if (!active || currentRequest !== requestId) return;

>>>>>>> Stashed changes
      setUser(firebaseUser);
      setProfile(userDoc);
      setIsSiteAdmin(
        adminRole === "admin" || adminRole === "moderator",
      );
      setSiteAdminRole(adminRole);
      setLoading(false);
    });
<<<<<<< Updated upstream
    return unsubscribe; // stop listening when the provider unmounts
=======

    return () => {
      active = false;
      requestId++;
      unsubscribe();
    };
>>>>>>> Stashed changes
  }, []);

  const value = {
    user,
    profile,
    loading,
<<<<<<< Updated upstream
    displayName: profile?.firstName + " " + profile?.lastName || 
        user?.firstName + " " + user?.lastName || 
        user?.email || 
        "",
=======
    displayName: fullName(profile) || user?.displayName || user?.email || "",
    isSiteAdmin,
    siteAdminRole,
>>>>>>> Stashed changes
    signOut: () => firebaseSignOut(auth),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}