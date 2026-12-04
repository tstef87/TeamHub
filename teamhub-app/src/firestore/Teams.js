// src/firestore/Teams.js
import {
  collection,
  getDocs,
  getDoc,
  doc,
  query,
<<<<<<< Updated upstream
  orderBy,          // needed by getTeamEvents
  runTransaction,   // needed by createTeam
  writeBatch,
  // serverTimestamp,  // re-enable with createdAt below
} from "firebase/firestore";
// import { auth, db } from "../firebase";
import { db } from "../firebase";
=======
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import { cleanMember } from "./Roster";
>>>>>>> Stashed changes

export const TEAMS_COLLECTION = "teams";

export const normalizeName = (name) => (name ?? "").trim().toLowerCase();

// Cleans Team Name for DB ID
export const teamIdFromName = (name) =>
  normalizeName(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

<<<<<<< Updated upstream
// Checks to see if Team name exists before adding Team
=======
const teamRef = (teamId) => doc(db, TEAMS_COLLECTION, teamId);

>>>>>>> Stashed changes
export async function teamNameExists(name) {
  const id = teamIdFromName(name);
  if (!id) return false;
  const snap = await getDoc(teamRef(id));
  return snap.exists();
}

// Get Team info
export async function getTeam(id) {
  const snap = await getDoc(teamRef(id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getTeams() {
  const snap = await getDocs(collection(db, TEAMS_COLLECTION));
<<<<<<< Updated upstream
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
=======
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter(isApproved);
}

export async function getMyPendingTeams(uid) {
  if (!uid) return [];
  const q = query(
    collection(db, TEAMS_COLLECTION),
    where("admins", "array-contains", uid),
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((team) => team.approved === false);
}

export async function getFollowedTeamIds(userId) {
  if (!userId) throw new Error("A signed-in user is required to load followed teams.");

  const snap = await getDocs(collection(db, "users", userId, "followedTeams"));
  return snap.docs.map((followDoc) => followDoc.id);
}

export async function getFollowedTeams(userId) {
  const [teams, followedTeamIds] = await Promise.all([
    getTeams(),
    getFollowedTeamIds(userId),
  ]);
  const followedIds = new Set(followedTeamIds);
  return teams.filter((team) => followedIds.has(team.id));
}

export async function setTeamFollowing(userId, teamId, shouldFollow) {
  if (!userId) throw new Error("A signed-in user is required to follow a team.");

  const teamDocument = teamRef(teamId);
  const followRef = doc(db, "users", userId, "followedTeams", teamId);

  return runTransaction(db, async (transaction) => {
    const [teamSnap, followSnap] = await Promise.all([
      transaction.get(teamDocument),
      transaction.get(followRef),
    ]);

    if (!teamSnap.exists()) throw new Error("This team no longer exists.");

    const isFollowing = followSnap.exists();
    const rawFollowers = Number(teamSnap.data().followers);
    const followerCount = Number.isFinite(rawFollowers) ? rawFollowers : 0;

    if (isFollowing === shouldFollow) {
      return { isFollowing, followers: followerCount };
    }

    if (shouldFollow) {
      transaction.set(followRef, { teamId });
    } else {
      transaction.delete(followRef);
    }

    const followers = Math.max(0, followerCount + (shouldFollow ? 1 : -1));
    transaction.update(teamDocument, { followers });

    return { isFollowing: shouldFollow, followers };
  });
>>>>>>> Stashed changes
}

// Get Team Calendar
export async function getTeamEvents(id) {
  const q = query(
    collection(db, TEAMS_COLLECTION, id, "events"),
    orderBy("start")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

<<<<<<< Updated upstream
export async function createTeam({ name, description = "", org_cat = "",
  org = "", events = [], admins = [] }) {
=======
export async function getEvent(teamId, eventId) {
  const snap = await getDoc(
    doc(db, TEAMS_COLLECTION, teamId, "events", eventId),
  );
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function setMemberPermissions(teamId, uid, { admin, canPost }) {
  const ref = teamRef(teamId);

  await runTransaction(db, async (tx) => {
    const admins = (await tx.get(ref)).data()?.admins ?? [];

    if (!admin && admins.length === 1 && admins[0] === uid) {
      throw new Error("A team needs at least one admin.");
    }

    tx.update(ref, {
      admins: admin ? arrayUnion(uid) : arrayRemove(uid),
      posters: canPost && !admin ? arrayUnion(uid) : arrayRemove(uid),
    });
  });
}

export const canPostOnTeam = (team, uid) =>
  Boolean(uid && (team?.admins?.includes(uid) || team?.posters?.includes(uid)));

export const isTeamMember = (team, uid) =>
  Boolean(uid && (team?.admins?.includes(uid) || team?.members?.includes(uid)));

// Check the current user's team-management permissions.
// The coaches array is maintained by Roster.js.
async function requireTeamManager(teamId) {
  const user = auth.currentUser;
  if (!user) throw new Error("You must be signed in.");

  const [teamSnap, siteAdminSnap] = await Promise.all([
    getDoc(teamRef(teamId)),
    getDoc(doc(db, "siteAdmins", user.uid)),
  ]);

  if (!teamSnap.exists()) throw new Error("This team no longer exists.");

  const team = teamSnap.data();
  const isSiteAdmin = ["admin", "moderator"].includes(
    siteAdminSnap.data()?.role,
  );
  const isTeamAdmin = (team.admins ?? []).includes(user.uid);
  const isCoach = (team.coaches ?? []).includes(user.uid);

  if (!isSiteAdmin && !isTeamAdmin && !isCoach) {
    throw new Error("You don't have permission to manage this team.");
  }

  return { user, team };
}

// Edit team details and update its administrators.
// The Firestore document ID never changes.
export async function editTeam(teamId, fields) {
  await requireTeamManager(teamId);

  const name = (fields.name ?? "").trim();
  const description = (fields.description ?? "").trim();
  const org_cat = (fields.org_cat ?? "").trim();
  const org = (fields.org ?? "").trim();
  const requestedAdmins = fields.admins;

  if (!name) throw new Error("Team name is required.");
  if (name.length < 3 || name.length > 32) {
    throw new Error("Team name must be between 3 and 32 characters.");
  }
  if (description.length > 250) {
    throw new Error("Description cannot exceed 250 characters.");
  }
  if (!org_cat) throw new Error("Organization category is required.");
  if (!org) throw new Error("Organization is required.");

  if (!Array.isArray(requestedAdmins) || requestedAdmins.length === 0) {
    throw new Error("A team must have at least one admin.");
  }

  const admins = [...new Set(requestedAdmins)];

  if (admins.some((uid) => typeof uid !== "string" || !uid.trim())) {
    throw new Error("Invalid team administrator.");
  }

  const rosterSnapshot = await getDocs(
    collection(db, TEAMS_COLLECTION, teamId, "roster"),
  );

  const rosterUids = new Set(
    rosterSnapshot.docs
      .map((member) => member.data().uid)
      .filter(Boolean),
  );

  if (admins.some((uid) => !rosterUids.has(uid))) {
    throw new Error("Only existing team roster members can be administrators.");
  }

  await runTransaction(db, async (transaction) => {
    const ref = teamRef(teamId);
    const snap = await transaction.get(ref);

    if (!snap.exists()) {
      throw new Error("This team no longer exists.");
    }

    transaction.update(ref, {
      name,
      description,
      org_cat,
      org,
      admins,
    });
  });
}

// Delete documents in manageable batches.
// Firestore batches are limited to 500 writes; 450 leaves headroom.
async function deleteDocumentRefs(refs) {
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db);
    refs.slice(i, i + 450).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function deleteCollectionDocuments(collectionRef) {
  const snapshot = await getDocs(collectionRef);
  await deleteDocumentRefs(snapshot.docs.map((document) => document.ref));
}

// Delete the team and the subcollections currently used by TeamHub.
// The team document is deliberately deleted last.
export async function deleteTeam(teamId) {
  await requireTeamManager(teamId);

  const teamDocument = teamRef(teamId);
  const postsCollection = collection(teamDocument, "posts");
  const postsSnapshot = await getDocs(postsCollection);

  // Delete each post's reactions before deleting the post itself.
  for (const postDocument of postsSnapshot.docs) {
    await deleteCollectionDocuments(
      collection(postDocument.ref, "reactions"),
    );
  }

  await deleteDocumentRefs(postsSnapshot.docs.map((post) => post.ref));

  // Remove events and roster entries.
  await deleteCollectionDocuments(collection(teamDocument, "events"));
  await deleteCollectionDocuments(collection(teamDocument, "roster"));

  // Remove the team chat's nested messages and follows, then its parent.
  const chatRef = doc(db, "messages", `gc_${teamId}`);

  if ((await getDoc(chatRef)).exists()) {
    await deleteCollectionDocuments(collection(chatRef, "messages"));
    await deleteCollectionDocuments(collection(chatRef, "follows"));
    await deleteDocumentRefs([chatRef]);
  }

  // Delete the parent team document only after all known child data is gone.
  await deleteDocumentRefs([teamDocument]);
}

export async function createTeam({
  name,
  description = "",
  org_cat = "",
  org = "",
  events = [],
  roster = [],
  admins = [],
}) {
>>>>>>> Stashed changes
  if (!admins.length) throw new Error("A team needs at least one admin.");

  const cleanName = (name ?? "").trim();
  if (!cleanName) throw new Error("Team name is required.");

  const id = teamIdFromName(cleanName);
  if (!id) throw new Error("Team name must include letters or numbers.");

<<<<<<< Updated upstream
  const teamRef = doc(db, TEAMS_COLLECTION, id);
=======
  const newTeamRef = teamRef(id);
  const cleanRoster = roster.map((member) => ({
    ...cleanMember(member),
    uid: member.uid ?? null,
    username: (member.username ?? "").trim() || null,
  }));

  const coaches = [
    ...new Set(
      cleanRoster
        .filter((member) => member.role === "coach" && member.uid)
        .map((member) => member.uid),
    ),
  ];

  const maxWrites = 498;
  if (events.length + cleanRoster.length > maxWrites) {
    throw new Error(
      `Too many calendar events and roster members (maximum ${maxWrites} combined).`,
    );
  }
>>>>>>> Stashed changes

  // The transaction makes the exists-check and the write one atomic step
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(newTeamRef);
    if (snap.exists()) throw new Error("A team with that name already exists.");
<<<<<<< Updated upstream
    tx.set(teamRef, {
=======

    tx.set(newTeamRef, {
>>>>>>> Stashed changes
      name: cleanName,
      description: description.trim(),
      org_cat,
      org,
<<<<<<< Updated upstream
<<<<<<< Updated upstream
      // members: ['test_user']
      admins, // array of user uids; the creator is the first admin
=======
      admins,
      coaches,
>>>>>>> Stashed changes
      followers: 0,
      // ownerId: user.uid,
      // ownerEmail: user.email,
      // createdAt: serverTimestamp(),
      pinnedAnnouncementsCount: 0,
=======
      admins, 
      approved: false,
      followers: 0,
      pinnedPostsCount: 0,
>>>>>>> Stashed changes
    });
  });

  for (let i = 0; i < events.length; i += 500) {
    const batch = writeBatch(db);
    events.slice(i, i + 500).forEach((ev) => {
      batch.set(doc(collection(db, TEAMS_COLLECTION, id, "events")), ev);
    });
    await batch.commit();
  }

<<<<<<< Updated upstream
  return id;
=======
export async function getAllTeamEvents() {
  const teams = await getTeams();

  const perTeam = await Promise.all(
    teams.map(async (team) =>
      (await getTeamEvents(team.id)).map((event) => ({
        ...event,
        teamId: team.id,
        teamName: team.name,
      })),
    ),
  );

  return perTeam.flat().sort(
    (a, b) => new Date(a.start) - new Date(b.start),
  );
>>>>>>> Stashed changes
}