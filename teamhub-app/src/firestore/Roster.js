
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase";

const TEAMS_COLLECTION = "teams";
const ROSTER_COLLECTION = "roster";

// Available team roles.
export const ROSTER_ROLES = [
  { value: "coach", label: "Coach" },
  { value: "leader", label: "Team Leader" },
  { value: "player", label: "Player" },
  { value: "member", label: "Member" },
  { value: "other", label: "Other" },
];

// Roles that receive a Message button.
export const CONTACT_ROLES = ["coach", "leader"];

// Return the display label for a roster member's role.
export function roleLabel(member) {
  if (member.role === "other") {
    return member.customRole || "Other";
  }

  return (
    ROSTER_ROLES.find((role) => role.value === member.role)?.label ??
    "Member"
  );
}

const rosterRef = (teamId) =>
  collection(db, TEAMS_COLLECTION, teamId, ROSTER_COLLECTION);

const memberRef = (teamId, memberId) =>
  doc(db, TEAMS_COLLECTION, teamId, ROSTER_COLLECTION, memberId);

function requireUser() {
  if (!auth.currentUser) {
    throw new Error("You must be logged in to edit the roster.");
  }
}

function cleanText(value) {
  const text = (value ?? "").toString().trim();
  return text || null;
}

// Validate and normalize roster form input.
export function cleanMember({
  name,
  email,
  role,
  customRole,
  position,
  number,
  canPostAnnouncements = false,
}) {
  const cleanName = cleanText(name);

  if (!cleanName) {
    throw new Error("Name is required.");
  }

  if (!ROSTER_ROLES.some((r) => r.value === role)) {
    throw new Error("Please choose a valid role.");
  }

  const cleanCustomRole =
    role === "other" ? cleanText(customRole) : null;

  if (role === "other" && !cleanCustomRole) {
    throw new Error("Please enter a role name.");
  }

  let cleanNumber = null;

  if (
    number !== undefined &&
    number !== null &&
    `${number}`.trim() !== ""
  ) {
    cleanNumber = Number(number);

    if (!Number.isInteger(cleanNumber) || cleanNumber < 0) {
      throw new Error("Number must be a whole number.");
    }
  }

  return {
    name: cleanName,
    email: cleanText(email)?.toLowerCase() ?? null,
    role,
    customRole: cleanCustomRole,
    position: cleanText(position),
    number: cleanNumber,

    // Coaches automatically have publishing privileges.
    // Only players can receive additional publishing permission.
    canPostAnnouncements:
      role === "player" && Boolean(canPostAnnouncements),
  };
}

// Check whether a UID, username, or email is already on the roster.
async function assertNotOnRoster(
  teamId,
  { uid, username, email },
  ignoreId = null
) {
  const checks = [
    uid && {
      field: "uid",
      value: uid,
      message: "That person is already on the roster.",
    },
    username && {
      field: "username",
      value: username,
      message: `@${username} is already on the roster.`,
    },
    email && {
      field: "email",
      value: email,
      message: `${email} is already on the roster.`,
    },
  ].filter(Boolean);

  for (const { field, value, message } of checks) {
    const snap = await getDocs(
      query(
        rosterRef(teamId),
        where(field, "==", value),
        limit(2)
      )
    );

    if (snap.docs.some((entry) => entry.id !== ignoreId)) {
      throw new Error(message);
    }
  }
}

// Retrieve the team's roster.
export async function getRoster(teamId) {
  const q = query(
    rosterRef(teamId),
    orderBy("addedAt", "asc")
  );

  const snap = await getDocs(q);

  return snap.docs.map((entry) => {
    const data = entry.data();

    return {
      id: entry.id,
      ...data,
      addedAt: data.addedAt?.toDate?.() ?? null,
    };
  });
}

// Add a member to the roster.
export async function addRosterMember(teamId, input) {
  requireUser();

  const member = cleanMember(input);

  const uid = input.uid ?? null;
  const username = cleanText(input.username);

  await assertNotOnRoster(teamId, {
    uid,
    username,
    email: member.email,
  });

  const data = {
    ...member,
    uid,
    username,
    addedAt: serverTimestamp(),
  };

  // Linked TeamHub accounts use their UID as the document ID.
  if (uid) {
    await setDoc(memberRef(teamId, uid), data);
    return uid;
  }

  // Unlinked members receive an automatically generated ID.
  const ref = await addDoc(rosterRef(teamId), data);

<<<<<<< Updated upstream
  return ref.id;
}

// Update an existing roster entry.
=======
  await addToMembers(teamId, uid);

  if (uid && member.role === "coach") {
    await updateDoc(teamRef(teamId), {
      coaches: arrayUnion(uid),
    });
  }

  return ref.id;
}

>>>>>>> Stashed changes
export async function updateRosterMember(teamId, memberId, input) {
  requireUser();

  const member = cleanMember(input);

  const link =
    input.uid !== undefined
      ? {
          uid: input.uid ?? null,
          username: cleanText(input.username),
        }
      : {};

<<<<<<< Updated upstream
  await assertNotOnRoster(
    teamId,
    {
      ...link,
      email: member.email,
    },
    memberId
  );
=======
  await assertNotOnRoster(teamId, { ...link, email: member.email }, memberId);

  const oldSnapshot = await getDoc(memberRef(teamId, memberId));
  if (!oldSnapshot.exists()) throw new Error("Roster entry not found.");

  const oldMember = oldSnapshot.data();
  const oldUid = oldMember.uid ?? null;
  const newUid = link.uid !== undefined ? link.uid : oldUid;
>>>>>>> Stashed changes

  await updateDoc(memberRef(teamId, memberId), {
    ...member,
    ...link,
    editedAt: serverTimestamp(),
  });
<<<<<<< Updated upstream
}

// Remove a member from the roster.
export async function removeRosterMember(teamId, memberId) {
  requireUser();

  await deleteDoc(memberRef(teamId, memberId));
}
=======

  if (newUid !== oldUid) {
    await removeFromMembers(teamId, oldUid);
    await addToMembers(teamId, newUid);
  }

  const oldWasCoach = oldMember.role === "coach" && oldUid;
  const newIsCoach = member.role === "coach" && newUid;

  if (oldWasCoach && (!newIsCoach || oldUid !== newUid)) {
    await updateDoc(teamRef(teamId), {
      coaches: arrayRemove(oldUid),
    });
  }

  if (newIsCoach && (!oldWasCoach || oldUid !== newUid)) {
    await updateDoc(teamRef(teamId), {
      coaches: arrayUnion(newUid),
    });
  }
}


export async function removeRosterMember(teamId, memberId) {
  requireUser();

  const snapshot = await getDoc(memberRef(teamId, memberId));
  if (!snapshot.exists()) throw new Error("Roster entry not found.");

  const member = snapshot.data();
  const uid = member.uid ?? null;

  await deleteDoc(memberRef(teamId, memberId));
  await removeFromMembers(teamId, uid);

  if (uid && member.role === "coach") {
    await updateDoc(teamRef(teamId), {
      coaches: arrayRemove(uid),
    });
  }
}
>>>>>>> Stashed changes
