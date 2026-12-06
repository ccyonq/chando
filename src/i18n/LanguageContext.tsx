import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'th';

const STORAGE_KEY = 'chando_lang';

export function detectBrowserLanguage(): AppLanguage {
  if (typeof navigator === 'undefined') return 'en';
  const candidates =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language];
  const primary = (candidates[0] || '').toLowerCase();
  return primary.startsWith('th') ? 'th' : 'en';
}

const translations = {
  en: {
    // Nav & Layout
    navDiscover: 'Discover',
    navMyProfile: 'My Profile',
    navProfile: 'Profile',
    navAlerts: 'Alerts',
    signIn: 'Sign In',
    signOut: 'Sign out',
    claimHandle: 'Claim @handle',
    jumpPlaceholder: 'Jump to @username',
    rulebookTitle: 'The CHANDO Rulebook',
    rule1Title: '01. Visitors command.',
    rule1Body: 'Profile owners cannot post text updates to their own feed.',
    rule2Title: '02. Proof photos only.',
    rule2Body: 'Reply exclusively with a compressed photo—zero text replies.',
    rule3Title: '03. 48-hour clock.',
    rule3Body: 'Click Will Do to lock in a dare and beat the live countdown.',
    activeDoers: 'Active Doers',
    langToggleLabel: 'ไทย',

    // Discover
    heroTitle: 'Visitors write the dares. You answer with photo proof only.',
    heroSubtitle:
      'CHANDO (ฉัน + Do) flips social feeds upside down: profile owners cannot post text updates—only prove they did what followers commanded.',
    openProfilePrefix: 'Open @',
    searchProfilePlaceholder: 'Open any profile by @username…',
    featuredDoers: 'Featured Doers',
    activeCountSuffix: 'active',
    readyForCommands: 'Ready for visitor commands.',
    doneLabel: 'done',
    discoverForYou: 'For You',
    discoverFollowing: 'Following',
    latestPhotoProofs: 'Latest Photo Proofs',
    followingTimelineHint: 'Proofs from creators you follow',
    tapHandleHint: 'Tap a handle to send a dare',
    noCompletedProofsYet:
      'No completed proofs yet. Claim your handle and share your profile link!',
    followingEmptySignIn: 'Sign in to view completed photo proofs from creators you follow.',
    followingEmptyNoFollows:
      'You are not following anyone yet. Open any creator profile and tap Follow!',
    followingEmptyNoProofs:
      'No completed photo proofs from the creators you follow yet.',

    // Profile
    loadingProfile: 'Loading @',
    notFoundSuffix: 'not found',
    notFoundDesc:
      'Nobody has claimed this CHANDO handle yet. You can claim it right now.',
    backToDiscover: 'Back to Discover',
    claimTargetPrefix: 'Claim @',
    completedProofsCount: 'completed proofs',
    editProfile: 'Edit Profile',
    follow: 'Follow',
    followingBtn: 'Following',
    share: 'Share',
    copied: 'Copied',
    followersStat: 'Followers',
    followingStat: 'Following',
    completedStat: 'Completed',
    acceptanceRateStat: 'Acceptance Rate',
    levelPrefix: 'Level',
    nextRankPrefix: 'Next rank Lv.',
    maxRank: 'Max Rank',
    visitorCommandedTitle: 'Your feed is visitor-commanded.',
    visitorCommandedBody:
      'Profile owners cannot post text updates here. Share your link so friends can send dares—then answer exclusively with photo proof.',
    commandTargetPrefix: 'Command @',
    commandPlaceholderPrefix: 'Dare @',
    commandPlaceholderSuffix: ' to do something creative…',
    postingAsPrefix: 'Posting as @',
    postingAsSuffix: ' (+5 EXP per like)',
    signInToPost: 'Sign in to post a command',
    sendCommand: 'Send Command',
    tabCompleted: 'Completed',
    tabInProgress: 'In Progress',
    tabPending: 'Pending',
    tabCommanded: 'Commanded',
    emptyCompleted:
      'No completed proofs yet. Accept a pending dare and upload a photo to get started!',
    emptyInProgress: 'No dares currently on the 48-hour clock.',
    emptyPendingOwner:
      'Your queue is clear. Share your profile link to collect new dares!',
    emptyPendingVisitorPrefix: 'No pending commands waiting for @',
    emptyPendingVisitorSuffix: '. Be the first to send one above!',
    emptyCommandedOwner:
      'You have not commanded anyone yet. Visit another creator profile to send a dare!',
    emptyCommandedVisitorPrefix: '@',
    emptyCommandedVisitorSuffix: ' has not commanded anyone else yet.',
    declinedHeader: "Declined Dares (Won't Do)",
    pinHelpToast: 'Tap Pin on any completed proof below.',

    // Boundary Tags
    boundariesLabel: 'Boundaries',
    boundariesHint: 'Choose which limits apply to dares sent to your profile',
    tag_noface: '#noface',
    tag_nonudity: '#nonudity',
    tag_noviolence: '#noviolence',

    // Hall of Fame & Lightbox
    hallOfFame: 'Hall of Fame',
    pinnedSuffix: 'pinned',
    pinCompletedSlot: 'Pin completed',
    commandedVerb: 'commanded',

    // Command Card
    commandedPrefix: 'Commanded',
    proofUnavailable: 'Proof photo unavailable',
    shareCard: 'Share Card',
    pin: 'Pin',
    pinned: 'Pinned',
    expPerLikeHint: '+10 Owner · +5 Cmd EXP / like',
    acceptedProofOnly: 'Accepted · Photo proof only',
    uploadProofPhoto: 'Upload Proof Photo',
    optimizedLabel: 'Optimized',
    noTextReply: 'No text reply',
    cancel: 'Cancel',
    publishProof: 'Publish Proof',
    willDo: 'Will Do',
    wontDo: "Won't Do",
    waitingForPrefix: 'Waiting for @',
    waitingForSuffix: "'s decision",
    declinedInlinePrefix: '@',
    declinedInlineSuffix: " declined this dare (Won't Do)",
    windowExpired: '48h window expired',
    timeLeftSuffix: 'left',
    topCommander: 'Top Commander',

    // Share Card Modal
    storyShareCard: 'Story Share Card',
    renderingCard: 'Rendering 9:16 card…',
    downloadPng: 'Download PNG',

    // Notifications
    notificationsTitle: 'Notifications',
    unreadSuffix: 'unread',
    markAllRead: 'Mark all read',
    signInAlertsTitle: 'Sign in to view alerts',
    signInAlertsDesc:
      'Get notified whenever someone sends you a command, accepts your dare, uploads proof, follows you, or levels you up.',
    noAlertsYet:
      'No alerts yet. Commands, likes, follows, proof uploads, and level-ups will appear here.',
    unreadClickDismiss: 'Unread · Click to dismiss',
    notifTabAll: 'All',
    notifTabCommands: 'Commands',
    notifTabLikes: 'Likes',
    notifTabFollowers: 'Followers',
    notifEmptyCommands: 'No command alerts yet. New dares, accepts, declines, and proof updates will appear here.',
    notifEmptyLikes: 'No like alerts yet. When people like your completed proofs, they will appear here.',
    notifEmptyFollowers: 'No follower alerts yet. When someone follows your profile, it will appear here.',

    // Auth Modal
    verifyEmailTitle: 'Verify your email',
    verifyEmailDescPrefix: 'We sent a verification link to',
    verifyEmailDescSuffix:
      'CHANDO requires verified accounts to prevent spam commands and EXP manipulation.',
    iVerifiedContinue: 'I verified — Continue',
    resendVerification: 'Resend verification email',
    claimYourHandle: 'Claim your @handle',
    claimHandleDesc:
      'Your profile link will be shareable everywhere. Visitors command you; you reply with proof photos only.',
    uniqueUsername: 'Unique Username',
    displayNameLabel: 'Display Name',
    shortBioLabel: 'Short Bio',
    bioPlaceholder: 'Tell visitors what kind of dares you love doing...',
    launchProfile: 'Launch My Profile',
    signInTitle: 'Sign in to CHANDO',
    createAccountTitle: 'Create your account',
    authSubtitle: 'Claim your unique @handle or command other creators.',
    continueWithGoogle: 'Continue with Google',
    orWithEmail: 'or with email',
    emailPlaceholder: 'Email address',
    passwordPlaceholder: 'Password (min 6 characters)',
    createAccountBtn: 'Create Account',
    noAccountLink: "Don't have an account? Create one",
    haveAccountLink: 'Already have an account? Sign in',

    // Edit Profile Modal
    bioLabel: 'Bio',
    autoCompressedHint: 'Auto-compressed under 600KB on upload',
    saveChanges: 'Save Changes',
    cropAvatarTitle: 'Crop Profile Photo',
    cropDragZoomHint: 'Drag to reposition and adjust zoom to frame your profile photo.',
    cropZoomLabel: 'Zoom',
    cropReset: 'Reset',
    cropApply: 'Apply Photo',

    // Toasts / Errors
    ownerCantLike: 'Owners cannot like their own proofs (prevents EXP farming).',
    signInToLike: 'Sign in to like proofs.',
    signInToFollow: 'Sign in to follow creators.',
    cantFollowSelf: 'You cannot follow yourself.',
    likedToast: 'Liked! +10 Owner EXP · +5 Commander EXP',
    unlikedToast: 'Like removed.',
    followedToastPrefix: 'Following @',
    unfollowedToastPrefix: 'Unfollowed @',
    welcomeDareText: 'I dare you to show what you are doing right now!',
    welcomeDareNotifMessage:
      '@chando sent your first dare! Tap Will Do and reply with photo proof.',
    signInToSendSaved: 'Register or sign in to send—your command stays ready here.',
    readyToSendAfterClaim: 'Profile ready! Press Send Command to submit your dare.',

    // Dashboard & Moderation
    navDashboard: 'Dashboard',
    adminDashboardTitle: 'Moderation Dashboard',
    adminDashboardSubtitle:
      'Review proof photos before public release and manage community safety.',
    adminAccessRestricted: 'Access Restricted',
    adminAccessRestrictedDesc:
      'This moderation dashboard is reserved exclusively for the official @chando account.',
    adminTabProofs: 'Pending Proofs',
    adminTabUsers: 'Users & Levels',
    adminTabFeatured: 'Featured Doers',
    adminNoPendingProofs: 'All caught up. No proof submissions waiting for moderation.',
    adminApprovePublish: 'Approve & Publish',
    adminDenyGuideline: 'Deny (Guideline)',
    adminDenyReasonPlaceholder: 'Optional guideline note (e.g., unclear or off-topic)...',
    adminProofApprovedToast: 'Proof approved and published to the feed.',
    adminProofDeniedToast: 'Proof denied. The creator has been notified.',
    adminSearchUsersPlaceholder: 'Search accounts by @username or name…',
    adminBanBtn: 'Ban Account',
    adminUnbanBtn: 'Unban',
    adminBannedBadge: 'Suspended',
    adminBanReasonDefault: 'Violated CHANDO community guidelines.',
    adminUserBannedToast: 'Account suspended: @',
    adminUserUnbannedToast: 'Suspension lifted: @',
    adminBanModalHint: 'Reason for suspension (optional):',
    adminBanModalTitle: 'Suspend Account',
    adminBanConfirmBtn: 'Confirm Ban',
    adminBanProofNote: 'This pending proof will also be denied.',
    adminBanReasonPrefix: 'Reason:',
    adminRefreshQueue: 'Refresh',
    adminSetLevelLabel: 'Level',
    adminSetLevelBtn: 'Set Level',
    adminFeatureBtn: 'Feature',
    adminFeaturedBadge: 'Featured',
    adminRemoveFeaturedBtn: 'Remove',
    adminFeaturedAddedToast: 'Added to Featured Doers: @',
    adminFeaturedRemovedToast: 'Removed from Featured Doers: @',
    adminFeaturedReorderedToast: 'Featured Doers order updated.',
    adminFeaturedTitle: 'Curated Featured Doers',
    adminFeaturedHint:
      'Selected creators appear in the Featured Doers strip on Discover in this exact order. When none are selected, Discover automatically shows the top 4 creators by EXP.',
    adminFeaturedEmpty:
      'No creators pinned yet. Add creators below or from the Users tab to customize Featured Doers.',
    adminFeaturedAddSection: 'Add Creator to Featured Doers',

    // Proof Moderation States
    proofPendingModerationTitle: 'Submitted · Pending Moderation Review',
    proofPendingModerationDesc:
      'Your proof photo will be published to the commander and public feed once approved by @chando.',
    proofRejectedBanner:
      'Your previous proof did not pass our community guidelines. Please upload a valid photo proof.',
    proofSubmittedToast:
      'Proof submitted for moderation review. It will publish once approved.',
    proofApprovedNotif: 'Your photo proof was approved and published!',
    proofRejectedNotif:
      'Your photo proof did not pass our community guidelines. Please upload a valid photo.',
    commanderProofApprovedNotifSuffix: ' uploaded photo proof for your command!',

    // Cooldown & Blocking & Bans
    cooldownActivePrefix: 'You already have an active dare waiting on @',
    cooldownActiveSuffix:
      '. You can send another once it is completed, declined, or the 48-hour timer expires.',
    blockUserPrefix: 'Block @',
    unblockUserPrefix: 'Unblock @',
    blockedToastPrefix: 'Blocked @',
    unblockedToastPrefix: 'Unblocked @',
    blockedByTitlePrefix: 'You have been blocked by @',
    blockedByDesc:
      'You cannot view their feed, Hall of Fame, or send commands to this account.',
    youBlockedTitlePrefix: 'You blocked @',
    youBlockedDesc: 'Feed content and interactions are hidden while this account is blocked.',
    accountBannedBannerTitle: 'Account Suspended',
    accountBannedBannerDesc:
      'Your account has been suspended for violating CHANDO community guidelines. Posting, proof uploads, likes, and follows are disabled.',
    profileSuspendedNotice:
      'This account has been suspended for violating CHANDO community guidelines.',
  },
  th: {
    // Nav & Layout
    navDiscover: 'สำรวจ',
    navMyProfile: 'โปรไฟล์ของฉัน',
    navProfile: 'โปรไฟล์',
    navAlerts: 'แจ้งเตือน',
    signIn: 'เข้าสู่ระบบ',
    signOut: 'ออกจากระบบ',
    claimHandle: 'จอง @username',
    jumpPlaceholder: 'ค้นหา @username',
    rulebookTitle: 'กติกา CHANDO',
    rule1Title: '01. ผู้เยี่ยมชมเป็นคนสั่ง',
    rule1Body: 'เจ้าของโปรไฟล์ไม่สามารถโพสต์ข้อความอัปเดตบนฟีดตัวเองได้',
    rule2Title: '02. ตอบด้วยรูปหลักฐานเท่านั้น',
    rule2Body: 'ตอบกลับได้เฉพาะรูปภาพที่บีบอัดแล้ว ห้ามพิมพ์ข้อความตอบ',
    rule3Title: '03. นับถอยหลัง 48 ชั่วโมง',
    rule3Body: 'กด "รับทำ" เพื่อเริ่มจับเวลาและส่งรูปพิสูจน์ให้ทันเวลา',
    activeDoers: 'ผู้ท้าทายยอดนิยม',
    langToggleLabel: 'EN',

    // Discover
    heroTitle: 'คนอื่นส่งคำท้า คุณตอบกลับด้วยรูปหลักฐานเท่านั้น',
    heroSubtitle:
      'CHANDO (ฉัน + Do) พลิกโฉมฟีดโซเชียล: เจ้าของโปรไฟล์โพสต์อัปเดตข้อความเองไม่ได้—ทำได้แค่ลงรูปหลักฐานพิสูจน์ว่าทำตามคำสั่งแล้ว',
    openProfilePrefix: 'เปิด @',
    searchProfilePlaceholder: 'เปิดโปรไฟล์ด้วย @username…',
    featuredDoers: 'โปรไฟล์แนะนำ',
    activeCountSuffix: 'คน',
    readyForCommands: 'พร้อมรับคำสั่งจากผู้เยี่ยมชม',
    doneLabel: 'สำเร็จ',
    discoverForYou: 'สำหรับคุณ',
    discoverFollowing: 'กำลังติดตาม',
    latestPhotoProofs: 'รูปหลักฐานล่าสุด',
    followingTimelineHint: 'รูปหลักฐานจากคนที่คุณติดตาม',
    tapHandleHint: 'แตะที่ชื่อเพื่อส่งคำท้า',
    noCompletedProofsYet:
      'ยังไม่มีรูปหลักฐานที่ทำสำเร็จ จอง @username แล้วแชร์ลิงก์ของคุณเลย!',
    followingEmptySignIn: 'เข้าสู่ระบบเพื่อดูรูปหลักฐานจากคนที่คุณติดตาม',
    followingEmptyNoFollows:
      'คุณยังไม่ได้ติดตามใคร เปิดโปรไฟล์ครีเอเตอร์แล้วกดติดตามได้เลย!',
    followingEmptyNoProofs: 'ยังไม่มีรูปหลักฐานที่ทำสำเร็จจากคนที่คุณติดตาม',

    // Profile
    loadingProfile: 'กำลังโหลด @',
    notFoundSuffix: 'ไม่พบโปรไฟล์นี้',
    notFoundDesc:
      'ยังไม่มีใครจอง @username นี้บน CHANDO คุณสามารถจองได้เลยตอนนี้',
    backToDiscover: 'กลับหน้าสำรวจ',
    claimTargetPrefix: 'จอง @',
    completedProofsCount: 'หลักฐานที่ทำสำเร็จ',
    editProfile: 'แก้ไขโปรไฟล์',
    follow: 'ติดตาม',
    followingBtn: 'กำลังติดตาม',
    share: 'แชร์',
    copied: 'คัดลอกแล้ว',
    followersStat: 'ผู้ติดตาม',
    followingStat: 'กำลังติดตาม',
    completedStat: 'สำเร็จแล้ว',
    acceptanceRateStat: 'อัตราการรับทำ',
    levelPrefix: 'เลเวล',
    nextRankPrefix: 'แรงค์ถัดไป Lv.',
    maxRank: 'แรงค์สูงสุด',
    visitorCommandedTitle: 'ฟีดนี้ถูกควบคุมโดยผู้เยี่ยมชม',
    visitorCommandedBody:
      'เจ้าของโปรไฟล์ไม่สามารถโพสต์ข้อความที่นี่ได้ แชร์ลิงก์ให้เพื่อนส่งคำสั่ง—แล้วตอบกลับด้วยรูปหลักฐานเท่านั้น',
    commandTargetPrefix: 'สั่ง @',
    commandPlaceholderPrefix: 'ท้า @',
    commandPlaceholderSuffix: ' ให้ทำอะไรสนุกๆ…',
    postingAsPrefix: 'โพสต์ในนาม @',
    postingAsSuffix: ' (+5 EXP ต่อไลก์)',
    signInToPost: 'เข้าสู่ระบบเพื่อส่งคำสั่ง',
    sendCommand: 'ส่งคำสั่ง',
    tabCompleted: 'สำเร็จแล้ว',
    tabInProgress: 'กำลังทำ',
    tabPending: 'รอดำเนินการ',
    tabCommanded: 'ที่สั่งคนอื่น',
    emptyCompleted:
      'ยังไม่มีรูปหลักฐานที่ทำสำเร็จ กดรับคำสั่งแล้วอัปโหลดรูปเพื่อเริ่มต้น!',
    emptyInProgress: 'ยังไม่มีคำสั่งที่กำลังนับถอยหลัง 48 ชั่วโมง',
    emptyPendingOwner:
      'คิวว่างอยู่! แชร์ลิงก์โปรไฟล์ของคุณเพื่อรับคำสั่งใหม่จากเพื่อนๆ',
    emptyPendingVisitorPrefix: 'ยังไม่มีคำสั่งที่รอ @',
    emptyPendingVisitorSuffix: ' ตัดสินใจ ส่งคำสั่งแรกด้านบนได้เลย!',
    emptyCommandedOwner:
      'คุณยังไม่ได้สั่งใครเลย ลองเข้าไปที่โปรไฟล์คนอื่นแล้วส่งคำท้าดูสิ!',
    emptyCommandedVisitorPrefix: '@',
    emptyCommandedVisitorSuffix: ' ยังไม่ได้สั่งคนอื่นเลย',
    declinedHeader: 'คำสั่งที่ปฏิเสธ (ไม่ทำ)',
    pinHelpToast: 'แตะปุ่ม "ปักหมุด" ที่รูปหลักฐานด้านล่างได้เลย',

    // Boundary Tags
    boundariesLabel: 'ขอบเขตคำท้า',
    boundariesHint: 'เลือกข้อจำกัดสำหรับคำสั่งที่ส่งถึงโปรไฟล์ของคุณ',
    tag_noface: '#ไม่โชว์หน้า',
    tag_nonudity: '#ไม่โป๊เปลือย',
    tag_noviolence: '#ไม่รุนแรง',

    // Hall of Fame & Lightbox
    hallOfFame: 'หอเกียรติยศ',
    pinnedSuffix: 'ปักหมุด',
    pinCompletedSlot: 'ปักหมุดผลงาน',
    commandedVerb: 'สั่งไว้ว่า',

    // Command Card
    commandedPrefix: 'สั่งถึง',
    proofUnavailable: 'ไม่สามารถโหลดรูปหลักฐานได้',
    shareCard: 'แชร์การ์ด',
    pin: 'ปักหมุด',
    pinned: 'ปักหมุดแล้ว',
    expPerLikeHint: '+10 เจ้าของ · +5 ผู้สั่ง EXP / ไลก์',
    acceptedProofOnly: 'รับทำแล้ว · ตอบด้วยรูปเท่านั้น',
    uploadProofPhoto: 'อัปโหลดรูปหลักฐาน',
    optimizedLabel: 'บีบอัดแล้ว',
    noTextReply: 'ไม่ใส่ข้อความตอบกลับ',
    cancel: 'ยกเลิก',
    publishProof: 'เผยแพร่หลักฐาน',
    willDo: 'รับทำ',
    wontDo: 'ไม่ทำ',
    waitingForPrefix: 'กำลังรอ @',
    waitingForSuffix: ' ตัดสินใจ',
    declinedInlinePrefix: '@',
    declinedInlineSuffix: ' ปฏิเสธคำสั่งนี้ (ไม่ทำ)',
    windowExpired: 'หมดเวลา 48 ชม.',
    timeLeftSuffix: 'ที่เหลือ',
    topCommander: 'นักสั่งตัวท็อป',

    // Share Card Modal
    storyShareCard: 'การ์ดสำหรับแชร์สตอรี่',
    renderingCard: 'กำลังสร้างการ์ด 9:16…',
    downloadPng: 'ดาวน์โหลด PNG',

    // Notifications
    notificationsTitle: 'การแจ้งเตือน',
    unreadSuffix: 'ยังไม่อ่าน',
    markAllRead: 'อ่านทั้งหมดแล้ว',
    signInAlertsTitle: 'เข้าสู่ระบบเพื่อดูการแจ้งเตือน',
    signInAlertsDesc:
      'รับการแจ้งเตือนเมื่อมีคนส่งคำสั่ง รับคำท้า อัปโหลดหลักฐาน ติดตามคุณ หรือเลเวลอัป',
    noAlertsYet: 'ยังไม่มีการแจ้งเตือน คำสั่ง การกดไลก์ การติดตาม รูปหลักฐาน และเลเวลอัปจะแสดงที่นี่',
    unreadClickDismiss: 'ยังไม่อ่าน · แตะเพื่ออ่านแล้ว',
    notifTabAll: 'ทั้งหมด',
    notifTabCommands: 'คำสั่ง',
    notifTabLikes: 'ถูกใจ',
    notifTabFollowers: 'ผู้ติดตาม',
    notifEmptyCommands: 'ยังไม่มีการแจ้งเตือนคำสั่ง เมื่อมีคำท้าใหม่ การรับทำ หรืออัปเดตหลักฐานจะแสดงที่นี่',
    notifEmptyLikes: 'ยังไม่มีการแจ้งเตือนถูกใจ เมื่อมีคนกดไลก์รูปหลักฐานของคุณจะแสดงที่นี่',
    notifEmptyFollowers: 'ยังไม่มีการแจ้งเตือนผู้ติดตาม เมื่อมีคนกดติดตามโปรไฟล์ของคุณจะแสดงที่นี่',

    // Auth Modal
    verifyEmailTitle: 'ยืนยันอีเมลของคุณ',
    verifyEmailDescPrefix: 'เราได้ส่งลิงก์ยืนยันไปยัง',
    verifyEmailDescSuffix:
      'CHANDO ต้องใช้บัญชีที่ยืนยันแล้วเพื่อป้องกันคำสั่งสแปมและการปั๊ม EXP',
    iVerifiedContinue: 'ฉันยืนยันแล้ว — ดำเนินการต่อ',
    resendVerification: 'ส่งอีเมลยืนยันอีกครั้ง',
    claimYourHandle: 'จอง @username ของคุณ',
    claimHandleDesc:
      'ลิงก์โปรไฟล์ของคุณสามารถแชร์ได้ทุกที่ คนอื่นเป็นคนสั่ง คุณตอบกลับด้วยรูปหลักฐานเท่านั้น',
    uniqueUsername: 'ชื่อผู้ใช้ (@username)',
    displayNameLabel: 'ชื่อที่แสดง',
    shortBioLabel: 'แนะนำตัวสั้นๆ',
    bioPlaceholder: 'บอกผู้เยี่ยมชมว่าคุณชอบรับคำท้าแบบไหน...',
    launchProfile: 'เปิดใช้งานโปรไฟล์ของฉัน',
    signInTitle: 'เข้าสู่ระบบ CHANDO',
    createAccountTitle: 'สร้างบัญชี CHANDO',
    authSubtitle: 'จอง @username เฉพาะตัวหรือส่งคำท้าให้ครีเอเตอร์คนอื่น',
    continueWithGoogle: 'ดำเนินการต่อด้วย Google',
    orWithEmail: 'หรือใช้อีเมล',
    emailPlaceholder: 'อีเมล',
    passwordPlaceholder: 'รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)',
    createAccountBtn: 'สร้างบัญชี',
    noAccountLink: 'ยังไม่มีบัญชี? สมัครสมาชิก',
    haveAccountLink: 'มีบัญชีอยู่แล้ว? เข้าสู่ระบบ',

    // Edit Profile Modal
    bioLabel: 'ไบโอ',
    autoCompressedHint: 'ระบบจะบีบอัดรูปให้ต่ำกว่า 600KB อัตโนมัติ',
    saveChanges: 'บันทึกการเปลี่ยนแปลง',
    cropAvatarTitle: 'ครอบตัดรูปโปรไฟล์',
    cropDragZoomHint: 'ลากเพื่อจัดตำแหน่งและปรับระดับซูมให้พอดีกรอบ',
    cropZoomLabel: 'ซูม',
    cropReset: 'รีเซ็ต',
    cropApply: 'ใช้รูปนี้',

    // Toasts / Errors
    ownerCantLike: 'เจ้าของโปรไฟล์ไม่สามารถกดไลก์หลักฐานของตัวเองได้',
    signInToLike: 'เข้าสู่ระบบเพื่อกดไลก์',
    signInToFollow: 'เข้าสู่ระบบเพื่อติดตามครีเอเตอร์',
    cantFollowSelf: 'ไม่สามารถติดตามตัวเองได้',
    likedToast: 'ถูกใจแล้ว! +10 เจ้าของ · +5 ผู้สั่ง EXP',
    unlikedToast: 'ยกเลิกการถูกใจแล้ว',
    followedToastPrefix: 'ติดตาม @',
    unfollowedToastPrefix: 'เลิกติดตาม @',
    welcomeDareText: 'ท้าให้ถ่ายรูปให้ดูหน่อยว่าตอนนี้กำลังทำอะไรอยู่!',
    welcomeDareNotifMessage:
      '@chando ส่งคำท้าแรกให้คุณแล้ว! กด "รับทำ" แล้วส่งรูปหลักฐานได้เลย',
    signInToSendSaved: 'สมัครสมาชิกหรือเข้าสู่ระบบเพื่อส่งคำสั่ง ข้อความของคุณยังอยู่ครบ',
    readyToSendAfterClaim: 'โปรไฟล์พร้อมแล้ว! กดปุ่มส่งคำสั่งเพื่อส่งคำท้าได้เลย',

    // Dashboard & Moderation
    navDashboard: 'แดชบอร์ด',
    adminDashboardTitle: 'แดชบอร์ดตรวจสอบและดูแลระบบ',
    adminDashboardSubtitle:
      'ตรวจสอบรูปหลักฐานก่อนเผยแพร่สาธารณะและจัดการความปลอดภัยของบัญชีผู้ใช้',
    adminAccessRestricted: 'จำกัดสิทธิ์การเข้าถึง',
    adminAccessRestrictedDesc:
      'แดชบอร์ดนี้สงวนไว้สำหรับบัญชีทางการ @chando เท่านั้น',
    adminTabProofs: 'หลักฐานรอตรวจ',
    adminTabUsers: 'ผู้ใช้และเลเวล',
    adminTabFeatured: 'ผู้ท้าทายแนะนำ',
    adminNoPendingProofs: 'ตรวจสอบครบแล้ว ไม่มีรูปหลักฐานที่รอการอนุมัติในขณะนี้',
    adminApprovePublish: 'อนุมัติและเผยแพร่',
    adminDenyGuideline: 'ปฏิเสธ (ไม่ผ่านเกณฑ์)',
    adminDenyReasonPlaceholder: 'ระบุเหตุผลเพิ่มเติม (ไม่บังคับ เช่น รูปไม่ชัดหรือไม่ตรงคำสั่ง)...',
    adminProofApprovedToast: 'อนุมัติและเผยแพร่รูปหลักฐานเรียบร้อยแล้ว',
    adminProofDeniedToast: 'ปฏิเสธรูปหลักฐานและส่งแจ้งเตือนให้ผู้สร้างแล้ว',
    adminSearchUsersPlaceholder: 'ค้นหาบัญชีด้วย @username หรือชื่อ…',
    adminBanBtn: 'ระงับบัญชี',
    adminUnbanBtn: 'ปลดระงับ',
    adminBannedBadge: 'ถูกระงับ',
    adminBanReasonDefault: 'ละเมิดหลักเกณฑ์ชุมชนของ CHANDO',
    adminUserBannedToast: 'ระงับบัญชีแล้ว: @',
    adminUserUnbannedToast: 'ปลดระงับบัญชีแล้ว: @',
    adminBanModalHint: 'เหตุผลในการระงับบัญชี (ไม่บังคับ):',
    adminBanModalTitle: 'ยืนยันการระงับบัญชี',
    adminBanConfirmBtn: 'ยืนยันระงับบัญชี',
    adminBanProofNote: 'รูปหลักฐานที่รอตรวจนี้จะถูกปฏิเสธด้วย',
    adminBanReasonPrefix: 'เหตุผล:',
    adminRefreshQueue: 'รีเฟรช',
    adminSetLevelLabel: 'เลเวล',
    adminSetLevelBtn: 'ตั้งเลเวล',
    adminFeatureBtn: 'แนะนำ',
    adminFeaturedBadge: 'แนะนำอยู่',
    adminRemoveFeaturedBtn: 'นำออก',
    adminFeaturedAddedToast: 'เพิ่มในผู้ท้าทายแนะนำแล้ว: @',
    adminFeaturedRemovedToast: 'นำออกจากผู้ท้าทายแนะนำแล้ว: @',
    adminFeaturedReorderedToast: 'อัปเดตลำดับผู้ท้าทายแนะนำแล้ว',
    adminFeaturedTitle: 'จัดลำดับผู้ท้าทายแนะนำ (Featured Doers)',
    adminFeaturedHint:
      'ครีเอเตอร์ที่เลือกจะแสดงในส่วน Featured Doers บนหน้าสำรวจตามลำดับนี้ หากยังไม่ได้เลือก ระบบจะแสดง 4 อันดับแรกตาม EXP อัตโนมัติ',
    adminFeaturedEmpty:
      'ยังไม่ได้ปักหมุดผู้ท้าทายแนะนำ เลือกเพิ่มครีเอเตอร์ด้านล่างหรือจากแท็บผู้ใช้ได้เลย',
    adminFeaturedAddSection: 'เพิ่มครีเอเตอร์เข้า Featured Doers',

    // Proof Moderation States
    proofPendingModerationTitle: 'ส่งแล้ว · รอการตรวจสอบจากผู้ดูแล',
    proofPendingModerationDesc:
      'รูปหลักฐานของคุณจะถูกเผยแพร่ไปยังผู้สั่งและฟีดสาธารณะทันทีหลังได้รับอนุมัติจาก @chando',
    proofRejectedBanner:
      'รูปหลักฐานก่อนหน้าของคุณไม่ผ่านหลักเกณฑ์ชุมชน กรุณาอัปโหลดรูปหลักฐานใหม่ที่เหมาะสม',
    proofSubmittedToast:
      'ส่งรูปหลักฐานรอตรวจสอบแล้ว ระบบจะเผยแพร่ทันทีเมื่อผ่านการอนุมัติ',
    proofApprovedNotif: 'รูปหลักฐานของคุณผ่านการอนุมัติและเผยแพร่แล้ว!',
    proofRejectedNotif:
      'รูปหลักฐานของคุณไม่ผ่านหลักเกณฑ์ชุมชนของเรา กรุณาอัปโหลดรูปหลักฐานใหม่',
    commanderProofApprovedNotifSuffix: ' อัปโหลดรูปหลักฐานสำหรับคำสั่งของคุณแล้ว!',

    // Cooldown & Blocking & Bans
    cooldownActivePrefix: 'คุณมีคำสั่งที่กำลังดำเนินการอยู่กับ @',
    cooldownActiveSuffix:
      ' อยู่แล้ว คุณจะส่งคำสั่งใหม่ได้เมื่อคำสั่งเดิมเสร็จสิ้น ปฏิเสธ หรือครบกำหนด 48 ชั่วโมง',
    blockUserPrefix: 'บล็อก @',
    unblockUserPrefix: 'ปลดบล็อก @',
    blockedToastPrefix: 'บล็อก @',
    unblockedToastPrefix: 'ปลดบล็อก @',
    blockedByTitlePrefix: 'คุณถูกบล็อกโดย @',
    blockedByDesc:
      'คุณไม่สามารถดูรายการคำท้า หอเกียรติยศ หรือส่งคำสั่งถึงบัญชีนี้ได้',
    youBlockedTitlePrefix: 'คุณได้บล็อก @',
    youBlockedDesc: 'เนื้อหาและการโต้ตอบกับบัญชีนี้ถูกซ่อนอยู่ระหว่างการบล็อก',
    accountBannedBannerTitle: 'บัญชีถูกระงับการใช้งาน',
    accountBannedBannerDesc:
      'บัญชีของคุณถูกระงับเนื่องจากละเมิดหลักเกณฑ์ชุมชนของ CHANDO จึงไม่สามารถส่งคำสั่ง อัปโหลดหลักฐาน กดไลก์ หรือติดตามได้',
    profileSuspendedNotice:
      'บัญชีนี้ถูกระงับการใช้งานเนื่องจากละเมิดหลักเกณฑ์ชุมชนของ CHANDO',
  },
} as const;

export type TranslationDict = typeof translations.en;

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'th' || saved === 'en') return saved;
    } catch {
      // Ignore storage access errors
    }
    return detectBrowserLanguage();
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'th' ? 'en' : 'th');
  }, [lang, setLang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t: translations[lang] as TranslationDict }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider.');
  }
  return ctx;
}
