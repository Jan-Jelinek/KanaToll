# Answers for the store forms

Ready to paste into the Chrome Web Store dashboard and Microsoft Partner Center, which ask almost the same questions. The stores compare these answers with the privacy policy, the welcome screen and the code, so change them together.

## Before submitting

- [ ] <https://kanatoll.com/privacy> opens. A broken link gets the extension rejected.
- [ ] The Chrome developer account uses an email address you want to keep. It can't be changed later.
- [ ] 2-step verification is on for that account.

## Chrome and Edge: privacy

### Single purpose

> Kana Toll limits time on distracting websites. It locks the sites the user chooses, and unlocks them for some minutes when the user answers questions about Japanese characters and words.

### Why each permission is needed

**storage**

> Saves the user's settings, the remaining minutes and their learning progress on their own device.

**scripting**

> Shows the lock screen on exactly the sites the user put on their list. The list can change at any time, so the lock screen's script is registered while the extension runs instead of in the manifest. The script is part of the package.

**Host permissions: optional access to any site**

> The lock screen and the timer appear on top of the sites the user wants to limit, so the extension needs access to those sites. YouTube Shorts can be locked on its own, which needs access to all of YouTube, because Shorts open without a new page load. It has no access to any site after installing. Access is requested for one site at a time, when the user adds it to their list, and given back when they remove it. The optional pattern is broad because users can type in any site. On a locked site, the extension checks the page's address to know whether that page should be locked, and whether a text box is empty so a half-written post isn't interrupted. Neither is saved or sent anywhere.

### Remote code

> No, I am not using remote code.

### Data usage

Tick these two, and nothing else:

- [x] **Web history**, because it checks the address of pages on locked sites and saves the list of sites to lock.
- [x] **Website content**, because it checks whether a text box on a locked site is empty.

Nothing is sent or kept from either check. Google doesn't say whether that counts as collecting, but its [FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) wants local use disclosed too, and ticking too little is what gets extensions removed.

Then tick all three statements. They are true:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy

> https://kanatoll.com/privacy

## All stores: part of the description

Google wants this in the description as well, and not only in the privacy policy.

> YOUR DATA STAYS WITH YOU
> Kana Toll saves your settings, the list of sites you lock, today's time and your learning progress in your browser. On the sites you lock, it checks the page's address to know whether to lock it, and whether you're in the middle of writing a post so you can finish it. It doesn't save either of those, or which pages you visit. Nothing is sent to us or to anyone else, and removing the extension deletes everything. It asks for your OK before it starts.

## Notes for the reviewers

> No account is needed. After installing, a welcome screen opens. Click "Agree and choose sites", tick "X / Twitter" and allow access, then open https://x.com. The lock screen appears there. Click "Start round" and answer the questions to unlock the site for some minutes, or click "Use free 15 min skip". Other sites can be added under Settings > Sites.

## Firefox

There is no form about data. `extension/wxt.config.ts` already declares that no data leaves the browser. Add the link to the privacy policy to the listing, and use the description and the notes above. Mozilla also asks for the source code with every upload, because the build bundles it.
