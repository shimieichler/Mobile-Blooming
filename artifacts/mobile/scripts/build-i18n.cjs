/**
 * Builds src/i18n/en.json and yi.json from the web app's reviewed string sheet
 * (attached_assets/yiddish-review-sheet_*.csv) plus mobile-only keys (m.*).
 * Run: node scripts/build-i18n.cjs
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../../..');
const csvPath = fs
  .readdirSync(path.join(root, 'attached_assets'))
  .filter((f) => f.startsWith('yiddish-review-sheet') && f.endsWith('.csv'))
  .map((f) => path.join(root, 'attached_assets', f))
  .sort()
  .pop();
if (!csvPath) throw new Error('review sheet CSV not found');

function parseCsv(t) {
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n') {
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else if (c !== '\r') f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

const rows = parseCsv(fs.readFileSync(csvPath, 'utf8')).slice(1).filter((r) => r.length >= 4 && r[1]);
const en = {};
const yi = {};
for (const r of rows) {
  const [, key, english, draft, correction] = r;
  en[key] = english;
  yi[key] = correction && correction.trim() ? correction.trim() : draft;
}

// Mobile-only keys. English / Yiddish pairs.
const m = {
  "m.list.lists": ["Lists", "רשימות"],
  "m.list.empty": ["Nothing here yet", "דאָ איז נאָך גאָרנישט"],
  "m.list.noMatch": ["Nothing matches", "גאָרנישט שטימט"],
  "m.list.more": ["Show more", "ווײַזט מער"],
  "m.list.count": ["{{count}} in this list", "{{count}} אין דער רשימה"],
  "m.list.notFound": ["This record was not found", "מען האָט דעם רעקאָרד נישט געפונען"],
  "m.work.exit": ["Exit work mode", "ארויס פון ארבעט־מאָדע"],
  "m.work.exitShort": ["Exit", "אַרויס"],
  "m.work.loading": ["Loading the queue…", "לאָדט די ריי…"],
  "m.work.loadFailed": ["Could not load the full queue. Check your connection.", "מען קען נישט לאָדן די גאַנצע ריי. קאָנטראָלירט די פֿאַרבינדונג."],
  "m.work.queue": ["Queue", "ריי"],
  "m.work.position": ["{{n}} of {{total}}", "{{n}} פון {{total}}"],
  "m.work.through": ["Work through {{count}} {{items}}", "אַרבעט דורך {{count}} {{items}}"],
  "m.work.throughSelected": ["Work through {{n}} selected", "אַרבעט דורך {{n}} אויסגעקליבענע"],
  "m.work.hint": ["Opens them one by one. Hold a row to pick only some.", "עפֿנט זיי איינס נאָך איינס. האַלט אַ שורה צו קלײַבן נאָר עטלעכע."],
  "m.work.resume": ["Continue: {{name}} · {{position}}", "ווײַטער: {{name}} · {{position}}"],
  "m.work.capReached": ["You have {{count}} work runs open. Exit one first (oldest: {{name}}).", "איר האָט {{count}} אַרבעט־לויפֿן אָפֿן. מאַכט צו איינעם (דער עלטסטער: {{name}})."],
  "m.work.next": ["Next", "קומענדיגע"],
  "m.work.skip": ["Skip", "איבערהיפּן"],
  "m.work.done": ["Done", "געטאָן"],
  "m.work.skipped": ["skipped", "איבערגעהיפּט"],
  "m.work.chunkFirst": ["First {{n}} of {{total}}", "ערשטע {{n}} פון {{total}}"],
  "m.work.chunkNext": ["{{from}}–{{to}} of {{total}}", "{{from}}–{{to}} פון {{total}}"],
  "m.work.continue": ["Continue with the next ones", "ווייטער מיט די קומענדיגע"],
  "m.work.passed_one": ["1 task was done or removed elsewhere and was passed over", "1 אויפגאבע איז געטאָן אָדער אוועקגענומען געווארן אנדערשוואו און איז איבערגעהיפּט"],
  "m.work.passed_other": ["{{count}} tasks were done or removed elsewhere and were passed over", "{{count}} אויפגאבעס זענען געטאָן אָדער אוועקגענומען געווארן אנדערשוואו און זענען איבערגעהיפּט"],
  "m.work.allDone": ["All done", "אַלץ געטאָן"],
  "m.work.end": ["You reached the end", "איר זענט געקומען צום סוף"],
  "m.work.stillOpen": ["Still open: {{count}}", "נאָך אָפֿן: {{count}}"],
  "m.work.backToSkipped": ["Go back to them", "גייט צוריק צו זיי"],
  "m.work.outcome": ["Outcome", "רעזולטאַט"],
  "m.work.note": ["Call note", "נאָטיץ פֿון דעם רוף"],
  "m.work.nextCall": ["Next call", "קומענדיקער רוף"],
  "m.work.automatic": ["Set by the result", "לויטן רעזולטאַט"],
  "m.work.finish": ["Finish", "פֿאַרענדיקן"],
  "m.work.withoutCall": ["Log without a call", "שרייבט אָן אַ רוף"],
  "m.work.loggedNext": ["Done: {{task}} → next call {{when}}", "געטאָן: {{task}} → נעקסטער רוף {{when}}"],
  "m.work.logged": ["Done: {{task}}", "געטאָן: {{task}}"],
  "m.work.followUp": ["Pick a follow-up, or complete without one.", "קלײַבט אַ נאָכפאָלג, אָדער ענדיקט אָן."],
  "m.work.completeOnly": ["Complete, no follow-up", "ענדיקן, אָן נאָכפאָלג"],
  "m.work.completeWith": ["Complete with follow-up", "ענדיקן מיט נאָכפאָלג"],
  "m.work.followUpMade": ["Follow-up created: {{title}}", "נאָכפאָלג געשאַפן: {{title}}"],
  "m.work.noDate": ["Not set", "נישט באַשטימט"],
  'm.login.pickAgent': ['Choose your name', 'קלײַבט אויס אײַער נאָמען'],
  'm.login.agentsOnly': ['This app is for agents only. Other roles use the web platform.', 'די אַפּ איז נאָר פֿאַר אַגענטן. אַנדערע ראָלעס נוצן די וועב פּלאַטפֿאָרמע.'],
  'm.login.language': ['Language', 'שפּראַך'],
  'm.login.signingIn': ['Signing in...', 'מען לאָגט אײַן...'],
  'm.auth.body': ["Sign in with your work e-mail. Only invited team members get in.", "לאָגט זיך אײַן מיט אײַער אַרבעט-אימעיל. נאָר פאַרבעטענע טים-מיטגלידער קומען אַרײַן."],
  'm.auth.password': ["Password", "פּאַסוואָרט"],
  'm.auth.emailHint': ["Type your email here", "שרײַבט דאָ אײַער אימעיל"],
  'm.auth.passwordHint': ["Type your password here", "שרײַבט דאָ אײַער פּאַסוואָרט"],
  'm.auth.showPassword': ["Show password", "ווײַזט פּאַסוואָרט"],
  'm.auth.hidePassword': ["Hide password", "באַהאַלט פּאַסוואָרט"],
  'm.auth.forgot': ["Forgot password?", "פאַרגעסן פּאַסוואָרט?"],
  'm.auth.forgotBody': ["Enter your work e-mail and we will send you a link to choose a password.", "שרײַבט אַרײַן אײַער אַרבעט-אימעיל און מיר וועלן אײַך שיקן אַ לינק צו קלײַבן אַ פּאַסוואָרט."],
  'm.auth.sendLink': ["Send link", "שיקט לינק"],
  'm.auth.linkSent': ["If this e-mail is on the team, a link is on its way. Check your inbox and the spam folder, then come back here to sign in.", "אויב דער אימעיל איז אין טים, איז אַ לינק אויפן וועג. קוקט אין אײַער אינבאָקס און אין ספּעם, און קומט צוריק אַהער זיך אײַנצולאָגן."],
  'm.auth.backToSignIn': ["Back to sign in", "צוריק צום אײַנלאָגן"],
  'm.auth.errors.invalid_credentials': ["The e-mail or password is not right.", "דער אימעיל אָדער פּאַסוואָרט איז נישט ריכטיק."],
  'm.auth.errors.too_many_tries': ["Too many tries. Wait a while and try again.", "צו פיל פּרוּוון. וואַרט אַ ווײַלע און פּרובירט נאָכאַמאָל."],
  'm.auth.errors.not_configured': ["Sign-in e-mail is not set up yet. Ask your administrator.", "אימעיל פאַרן אײַנלאָגן איז נאָך נישט אײַנגעשטעלט. פרעגט אײַער אַדמיניסטראַטאָר."],
  'm.auth.errors.network': ["No connection to the server. Try again.", "נישטאָ קיין פאַרבינדונג צום סערווער. פּרובירט נאָכאַמאָל."],
  'm.auth.switchAccount': ["Use another account", "ניצט אַן אַנדער אַקאַונט"],
  'm.auth.notInvited.title': ["No access", "קיין צוטריט"],
  'm.auth.notInvited.body': ["This account doesn't have access to Blooming Realty. Use the account you were invited with, or ask your administrator.", "דער אַקאַונט האָט נישט קיין צוטריט צו Blooming Realty. ניצט דעם אַקאַונט מיט וועלכן איר זענט פאַרבעטן געוואָרן, אָדער פרעגט אײַער אַדמיניסטראַטאָר."],
  'm.auth.orgRequired.title': ["Several organisations", "עטלעכע אָרגאַניזאַציעס"],
  'm.auth.orgRequired.body': ["Your e-mail belongs to more than one organisation. Choosing one is not available yet; ask an administrator.", "אײַער אימעיל געהערט צו מער ווי איין אָרגאַניזאַציע. אויסקלײַבן איינע איז נאָך נישט פאַראַן; בעט אַן אַדמיניסטראַטאָר."],
  'm.auth.error.title': ["Could not load your profile", "מען האָט נישט געקענט לאָדן אײַער פּראָפיל"],
  'm.auth.error.body': ["The server did not answer as expected. Sign out and try again; if it keeps happening, tell an administrator.", "דער סערווער האָט נישט געענטפערט ווי געריכט. לאָגט זיך אויס און פּרובירט נאָך אַ מאָל; אויב עס האַלט אָן, זאָגט אַן אַדמיניסטראַטאָר."],
  'm.today.title': ['Today', 'הײַנט'],
  'm.today.priorities': ['Top priorities', 'הויפּט פּריאָריטעטן'],
  'm.today.emptyPriorities': ['No open tasks. Enjoy the quiet.', 'קיין אָפֿענע טאַסקס. געניסט די רו.'],
  'm.today.missedNotReturned': ['Missed call, not returned', 'פֿאַרפֿעלטער רוף, נישט צוריקגערופֿן'],
  'm.today.exclusivityIn_one': ['Exclusivity ends in {{count}} day', 'עקסקלוסיוויטעט ענדיקט זיך אין {{count}} טאָג'],
  'm.today.exclusivityIn_other': ['Exclusivity ends in {{count}} days', 'עקסקלוסיוויטעט ענדיקט זיך אין {{count}} טעג'],
  'm.today.lowAttention': ['Low attention listing', 'ליסטינג מיט ווייניק אַקטיוויטעט'],
  'm.today.callBack': ['Call back', 'צוריקרופֿן'],
  'm.tabs.today': ['Today', 'הײַנט'],
  'm.tabs.tasks': ['Tasks', 'טאַסקס'],
  'm.tabs.contacts': ['Contacts', 'קאָנטאַקטן'],
  'm.tabs.inbox': ['Inbox', 'אינבאָקס'],
  'm.tabs.assistant': ['Assistant', 'אַסיסטענט'],
  'm.header.alerts': ['Alerts', 'מעלדונגען'],
  'm.header.settings': ['Settings', 'אײַנשטעלונגען'],
  'm.menu.title': ["Menu", "מעניו"],
  'm.menu.group.overview': ["Overview", "איבערבליק"],
  'm.menu.dashboard': ["Dashboard", "דעשבאָרד"],
  'm.menu.today': ["Work Mode", "אַרבעטס־מאָדע"],
  'm.menu.group.pipeline_lists': ["Pipelines", "פּײַפּליינס"],
  'm.menu.sellers': ["Sellers", "פאַרקויפער"],
  'm.menu.buyers': ["Buyers", "קונים"],
  'm.menu.deals': ["Deals", "דילס"],
  'm.menu.group.work': ["Work", "אַרבעט"],
  'm.menu.projects': ["Projects", "פּראָיעקטן"],
  'm.menu.tasks': ["Tasks", "אויפגאַבן"],
  'm.menu.calendar': ["Calendar", "קאַלענדאַר"],
  'm.menu.inbox': ["Inbox", "אינבאָקס"],
  'm.menu.ai': ["AI assistant", "AI אַסיסטענט"],
  'm.menu.group.people_places': ["People & places", "מענטשן און ערטער"],
  'm.menu.contacts': ["Contacts", "קאָנטאַקטן"],
  'm.menu.properties': ["Properties", "פּראָפּערטיס"],
  'm.menu.group.admin': ["Admin", "אַדמיניסטראַציע"],
  'm.menu.team': ["Team", "טים"],
  'm.menu.payments': ["Payments", "צאָלונגען"],
  'm.menu.automations': ["Automations", "אויטאָמאַציעס"],
  'm.menu.group.coming_soon': ["Coming soon", "באַלד"],
  'm.menu.campaigns': ["Campaigns", "קאַמפּיינס"],
  'm.menu.matching': ["Matching", "צופּאַסונג"],
  'm.menu.areas': ["Areas", "געגנטן"],
  'm.tasks.filters': ['Filters', 'פֿילטערס'],
  'm.tasks.type': ['Type', 'סאָרט'],
  'm.tasks.priority': ['Priority', 'פּריאָריטעט'],
  'm.tasks.related': ['Related', 'פֿאַרבונדן'],
  'm.tasks.relatedAny': ['Any', 'אַלע'],
  'm.tasks.relatedContact': ['Contact', 'קאָנטאַקט'],
  'm.tasks.relatedProperty': ['Property', 'פּראָפּערטי'],
  'm.tasks.clearFilters': ['Clear filters', 'אויסלאָשן פֿילטערס'],
  'm.tasks.apply': ['Apply', 'אָנווענדן'],
  'm.tasks.noMatch': ['No tasks match', 'קיין טאַסקס פּאַסן נישט'],
  'm.tasks.noMatchBody': ['Try another segment or clear the filters.', 'פּרובירט אַן אַנדער אָפּטייל אָדער לעשט אויס די פֿילטערס.'],
  'm.tasks.dueRelative': ['Due {{when}}', 'פֿעליק {{when}}'],
  'm.tasks.overdueBy': ['Overdue {{when}}', 'פֿאַרשפּעטיקט {{when}}'],
  'm.tasks.completedAt': ['Completed {{when}}', 'פֿאַרטיק {{when}}'],
  'm.tasks.snoozedUntilWhen': ['Snoozed until {{when}}', 'אָפּגעלייגט ביז {{when}}'],
  'm.tasks.pickDate': ['Pick a date', 'קלײַבט אַ דאַטע'],
  'm.tasks.snoozeTitle': ['Snooze until', 'אָפּלייגן ביז'],
  'm.task.notFound': ['Task not found', 'טאַסק נישט געפֿונען'],
  'm.task.description': ['Description', 'באַשרײַבונג'],
  'm.task.due': ['Due', 'פֿעליק'],
  'm.task.completeAnywayTitle': ['Signature still pending', 'אונטערשריפֿט נאָך נישט דאָ'],
  'm.task.completeAnywayBody': ['Signature still pending — complete anyway?', 'די אונטערשריפֿט פֿעלט נאָך — סײַ ווי פֿאַרטיק מאַכן?'],
  'm.task.completeAnyway': ['Complete anyway', 'סײַ ווי פֿאַרטיק מאַכן'],
  'm.task.openNext': ['Open', 'עפֿענען'],
  'm.task.deal': ['Deal', 'דיל'],
  'm.task.reopened': ['Task reopened', 'טאַסק ווידער געעפֿנט'],
  'm.task.claim': ["Claim", "נעמען"],
  'm.task.claimed': ["Task claimed", "אויפגאַבע גענומען"],
  'm.task.alreadyClaimed': ["Someone else already claimed this task", "אַן אַנדערער האָט שוין גענומען די אויפגאַבע"],
  'm.task.edit': ["Edit", "רעדאַקטירן"],
  'm.task.editTitle': ["Edit task", "רעדאַגירן אויפגאַבע"],
  'm.task.updated': ["Task updated", "אויפגאַבע דערהײַנטיקט"],
  'm.task.assignedToRole': ['Any {{role}}', 'יעדער {{role}}'],
  'm.task.attachmentsMock': ['Opens with the system viewer once the backend connects.', 'עפֿנט זיך מיטן סיסטעם־וויוער ווען די באַקענד ווערט פֿאַרבונדן.'],
  'm.newTask.title': ['New task', 'נײַער טאַסק'],
  'm.newTask.titleField': ['Title', 'טיטל'],
  'm.newTask.titlePlaceholder': ['What needs to happen?', 'וואָס דאַרף געשען?'],
  'm.newTask.due': ['Due', 'פֿעליק'],
  'm.newTask.today': ['Today', 'הײַנט'],
  'm.newTask.tomorrow': ['Tomorrow', 'מאָרגן'],
  'm.newTask.in3days': ['In 3 days', 'אין 3 טעג'],
  'm.newTask.nextWeek': ['Next week', 'קומענדיקע וואָך'],
  'm.newTask.note': ['Note', 'נאָטיץ'],
  'm.newTask.create': ['Create task', 'שאַפֿן טאַסק'],
  'm.contacts.notContacted': ['Not contacted yet', 'נאָך נישט קאָנטאַקטירט'],
  'm.contacts.sort': ['Sort', 'סאָרטירן'],
  'm.contacts.sortLast': ['Last contacted', 'לעצט קאָנטאַקטירט'],
  'm.contacts.sortName': ['Name', 'נאָמען'],
  'm.contacts.quick': ['Quick actions', 'שנעלע אַקציעס'],
  'm.contacts.count_one': ['{{count}} contact', '{{count}} קאָנטאַקט'],
  'm.contacts.count_other': ['{{count}} contacts', '{{count}} קאָנטאַקטן'],
  'm.contact.sms': ['SMS', 'SMS'],
  'm.contact.email': ['Email', 'אימעיל'],
  'm.contact.newTask': ['New task', 'נײַער טאַסק'],
  'm.contact.copy': ['Copy', 'קאָפּירן'],
  'm.contact.copied': ['Copied', 'קאָפּירט'],
  'm.contact.tab.profile': ['Profile', 'פּראָפֿיל'],
  'm.contact.phones': ['Phones', 'טעלעפֿאָנען'],
  'm.contact.emails': ['Emails', 'אימעילס'],
  'm.contact.address': ['Address', 'אַדרעס'],
  'm.contact.language': ['Language', 'שפּראַך'],
  'm.contact.source': ['Source', 'מקור'],
  'm.contact.assignedAgent': ['Assigned agent', 'צוגעטיילטער אַגענט'],
  'm.contact.linkedProperties': ['Linked properties', 'פֿאַרבונדענע פּראָפּערטיס'],
  'm.contact.openDeals': ['Open deals', 'אָפֿענע דילס'],
  'm.contact.noOpenTasks': ['No open tasks for this contact', 'קיין אָפֿענע טאַסקס פֿאַר דעם קאָנטאַקט'],
  'm.contact.dncHint': ['Blocked: do not contact', 'בלאָקירט: נישט קאָנטאַקטירן'],
  'm.contact.edit': ["Edit contact", "רעדאַקטירן קאָנטאַקט"],
  'm.contact.save': ["Save changes", "היטן ענדערונגען"],
  'm.contact.saved': ["Contact updated", "קאָנטאַקט דערהײַנטיקט"],
  'm.contact.addPhone': ["Add phone", "צולייגן טעלעפאָן"],
  'm.contact.addEmail': ["Add email", "צולייגן אימעיל"],
  'm.contact.firstName': ["First name", "ערשטער נאָמען"],
  'm.contact.lastName': ["Last name", "פאַמיליע נאָמען"],
  'm.contact.company': ["Company", "פירמע"],
  'm.contact.type': ["Contact type", "קאָנטאַקט סאָרט"],
  'm.contact.city': ["City", "שטאָט"],
  'm.contact.state': ["State", "סטעיט"],
  'm.contact.zip': ["ZIP", "זיפּ"],
  'm.contact.sourceDetail': ["Source detail", "מקור פּרטים"],
  'm.contact.cities.monroe': ["Monroe", "מאנרא"],
  'm.contact.cities.kiryas_joel': ["Kiryas Joel", "קרית יואל"],
  'm.contact.cities.blooming_grove': ["Blooming Grove", "בלומינג גראוו"],
  'm.contact.cities.chester': ["Chester", "טשעסטער"],
  'm.contact.error.required': ["Required", "דאַרף ווערן אויסגעפילט"],
  'm.contact.error.badPhone': ["Enter a 10-digit number, or + and the country code", "שרײַבט אַ נומער מיט 10 ציפערן, אָדער + מיטן לאַנד-קאָד"],
  'm.contact.error.badEmail': ["Enter a valid email address", "שרײַבט אַ ריכטיקן אימעיל אַדרעס"],
  'm.contact.error.duplicate': ["Already on this contact", "שוין דאָ בײַ דעם קאָנטאַקט"],
  'm.contact.error.check': ["Check the marked fields", "קוקט איבער די אָנגעצייכנטע פעלדער"],
  'm.contact.error.save': ["Could not save these changes.", "מען קען נישט היטן די ענדערונגען."],
  'm.contact.lang.en': ['English', 'ענגליש'],
  'm.contact.lang.yi': ['Yiddish', 'ייִדיש'],
  'm.timeline.callBack': ['Call back', 'צוריקרופֿן'],
  'm.timeline.play': ['Play recording', 'שפּילן רעקאָרדינג'],
  'm.timeline.recordingLater': ['Recording playback is available once the backend connects.', 'רעקאָרדינגס קען מען הערן ווען די באַקענד ווערט פֿאַרבונדן.'],
  'm.timeline.openThread': ['Open thread', 'עפֿענען שמועס'],
  'm.timeline.duration': ['{{minutes}} min', '{{minutes}} מינ׳'],
  'm.timeline.voicemail': ['Voicemail', 'וואָיסמעיל'],
  'm.timeline.noAnswer': ['No answer', 'קיין ענטפֿער'],
  'm.timeline.reached': ['Reached', 'דערגרייכט'],
  'm.timeline.returned': ['Returned', 'צוריקגערופֿן'],
  'm.timeline.today': ['Today', 'הײַנט'],
  'm.timeline.yesterday': ['Yesterday', 'נעכטן'],
  'm.sms.title': ['Messages', 'מעסעדזשעס'],
  'm.sms.placeholder': ['Write a message...', 'שרײַבט אַ מעסעדזש...'],
  'm.sms.templates': ['Templates', 'טעמפּלייטס'],
  'm.sms.send': ['Send', 'שיקן'],
  'm.sms.sending': ['Sending', 'מען שיקט'],
  'm.sms.sent': ['Sent', 'געשיקט'],
  'm.sms.delivered': ['Delivered', 'געליפֿערט'],
  'm.sms.failed': ['Failed', 'דורכגעפֿאַלן'],
  'm.sms.retry': ['Retry', 'נאָכאַמאָל'],
  'm.sms.optOut': ['This contact opted out of SMS. Use a call or email instead.', 'דער קאָנטאַקט האָט זיך אָפּגעזאָגט פֿון SMS. נוצט אַ רוף אָדער אימעיל.'],
  'm.sms.empty': ['No messages yet', 'נאָך קיין מעסעדזשעס'],
  'm.sms.emptyBody': ['Messages sent here are saved to the contact profile.', 'מעסעדזשעס געשיקט פֿון דאָ ווערן געהיטן אויפֿן קאָנטאַקט־פּראָפֿיל.'],
  'm.sms.tpl1': ['Hi {{name}}, this is {{agent}} from Blooming Realty. Is now a good time to talk?', 'שלום {{name}}, דאָ רעדט {{agent}} פֿון Blooming Realty. איז יעצט אַ גוטע צײַט צו רעדן?'],
  'm.sms.tpl2': ['I have a new property that matches what you are looking for. Can I send you the details?', 'איך האָב אַ נײַע פּראָפּערטי וואָס פּאַסט צו וואָס איר זוכט. קען איך אײַך שיקן די פּרטים?'],
  'm.sms.tpl3': ['Just confirming our showing. Please reply YES if the time still works.', 'איך באַשטעטיק אונדזער שאָוינג. ביטע ענטפֿערט YES אויב די צײַט פּאַסט נאָך.'],
  'm.sms.tpl4': ['I tried calling you. When would be a good time to call back?', 'איך האָב פּרובירט אײַך אָנרופֿן. ווען וואָלט געווען אַ גוטע צײַט צוריקצורופֿן?'],
  'm.sms.tpl5': ['Thank you for your time today. I will follow up with the next steps.', 'אַ דאַנק פֿאַר אײַער צײַט הײַנט. איך וועל נאָכפֿאָלגן מיט די קומענדיקע שריט.'],
  'm.inbox.title': ['Inbox', 'אינבאָקס'],
  'm.inbox.all': ['All', 'אַלע'],
  'm.inbox.calls': ['Calls', 'רופֿן'],
  'm.inbox.messages': ['Messages', 'מעסעדזשעס'],
  'm.inbox.empty': ['Inbox is empty', 'דער אינבאָקס איז ליידיק'],
  'm.inbox.emptyBody': ['Calls and messages with your contacts appear here.', 'רופֿן און מעסעדזשעס מיט אײַערע קאָנטאַקטן ווײַזן זיך דאָ.'],
  'm.inbox.missedCall': ['Missed call', 'פֿאַרפֿעלטער רוף'],
  'm.inbox.incoming': ['Incoming', 'אַרײַנקומענדיק'],
  'm.inbox.outgoing': ['Outgoing', 'אַרויסגייענדיק'],
  'm.call.title': ['Call {{name}}', 'רופֿן {{name}}'],
  'm.call.dial': ['Call', 'רופֿן'],
  'm.call.recordingNotice': ['Calls routed through the platform may be recorded.', 'רופֿן דורך דער פּלאַטפֿאָרמע קענען ווערן רעקאָרדירט.'],
  'm.call.noPhone': ['No phone number on file', 'קיין טעלעפֿאָן נומער אין די רעקאָרדס'],
  'm.call.dialerFailed': ['Could not open the phone dialer', 'מען האָט נישט געקענט עפֿענען דעם טעלעפֿאָן'],
  'm.call.logTitle': ['Log this call', 'פֿאַרשרײַבן דעם רוף'],
  'm.call.logBody': ['{{name}}, started {{when}}', '{{name}}, אָנגעהויבן {{when}}'],
  'm.call.outcome': ['Outcome', 'רעזולטאַט'],
  // the web platform's call results (seed/choices.json)
  'enum.callResult.no_answer': ["No answer", 'קיין ענטפֿער'],
  'enum.callResult.busy': ["Busy", 'פֿאַרנומען'],
  'enum.callResult.voicemail': ["Voicemail", 'קול־מעסעדזש'],
  'enum.callResult.not_in_service': ["Not in service", 'נישט אין סערוויס'],
  'enum.callResult.good_number': ["Good number", 'גוטער נומער'],
  'enum.callResult.do_not_call': ["Don't call again", 'נישט רופֿן מער'],
  'enum.callResult.wrong_person': ["Wrong person", 'נישט דער מענטש'],
  'm.call.duration': ['Duration (minutes)', 'לענג (מינוט)'],
  'm.call.note': ['Note', 'נאָטיץ'],
  'm.call.notePlaceholder': ['What was discussed?', 'וואָס האָט מען גערעדט?'],
  'm.call.createFollowUp': ['Create follow-up task', 'שאַפֿן אַ נאָכפֿאָלג־טאַסק'],
  'm.call.save': ['Save call', 'היטן רוף'],
  'm.call.skip': ['Skip', 'איבערהיפּן'],
  'm.call.logged': ['Call logged', 'רוף פֿאַרשריבן'],
  'm.call.followUpCreated': ['Follow-up task created', 'נאָכפֿאָלג־טאַסק געשאַפֿן'],
  'm.error.changed': ["Someone else changed this. Go back, refresh and try again.", "אַן אַנדערער האָט דאָס געטוישט. גייט צוריק, דערפרישט און פּרובירט נאָכאַמאָל."],
  'm.error.forbidden': ["You do not have permission to do this.", "איר האָט נישט קיין רשות דאָס צו טאָן."],
  'm.error.needsApproval': ["Sent for approval.", "געשיקט פאַר באַשטעטיקונג."],
  'm.soon.body': ["This screen is not connected to the platform yet.", "דער עקראַן איז נאָך נישט פאַרבונדן מיט דער פּלאַטפאָרמע."],
  'm.task.noDue': ["No due date", "קיין דאַטע"],
  'm.task.createdBy': ["Created by {{name}}", "באַשאַפן דורך {{name}}"],
  'm.task.createdAuto': ["Created automatically", "אויטאָמאַטיש באַשאַפן"],
  'm.task.completeAllTitle': ["Open checklist items", "אָפענע טשעקליסט פּונקטן"],
  'm.task.completeAllBody': ["This task has open checklist items. Complete them too?", "די אויפגאַבע האָט אָפענע טשעקליסט פּונקטן. זיי אויך פאַרענדיקן?"],
  'm.task.completeAll': ["Complete all", "אַלץ פאַרענדיקן"],
  'm.contacts.lastCalled': ["Last called", "לעצט גערופן"],
  'm.call.onTask': ["Saved on \"{{title}}\". The platform moves its date by the result.", "ווערט געהיט אויף \"{{title}}\". די פּלאַטפאָרמע רוקט די דאַטע לויטן רעזולטאַט."],
  'm.call.followUpFailed': ["Call saved, but the follow-up task was not created.", "דער רוף איז געהיט, אָבער די נאָכפאָלג אויפגאַבע איז נישט באַשאַפן געוואָרן."],
  'm.alerts.title': ['Alerts', 'מעלדונגען'],
  'm.alerts.unknownLink': ['This link cannot be opened on mobile.', 'דעם לינק קען מען נישט עפֿענען אויפֿן טעלעפֿאָן.'],
  'm.alerts.emptyBody': ['New tasks, missed calls and suggestions will appear here.', 'נײַע טאַסקס, פֿאַרפֿעלטע רופֿן און פֿאָרשלאָגן וועלן זיך ווײַזן דאָ.'],
  'm.assistant.proposal': ['Proposed update', 'פֿאָרגעלייגטע ענדערונג'],
  'm.assistant.confirm': ['Confirm', 'באַשטעטיקן'],
  'm.assistant.dismiss': ['Dismiss', 'אָפּוואַרפֿן'],
  'm.assistant.applied': ['Update applied', 'ענדערונג דורכגעפֿירט'],
  'm.assistant.dismissed': ['Dismissed', 'אָפּגעוואָרפֿן'],
  'm.assistant.thinking': ['Thinking', 'מען טראַכט'],
  'm.assistant.records': ['Records', 'רעקאָרדס'],
  'm.assistant.welcome': ['Ask about your tasks, investors and listings. Nothing is changed without your confirmation.', 'פֿרעגט וועגן אײַערע טאַסקס, אינוועסטאָרס און ליסטינגס. גאָרנישט ווערט געענדערט אָן אײַער באַשטעטיקונג.'],
  'm.assistant.clear': ['Clear history', 'אויסלאָשן היסטאָריע'],
  'm.property.title': ['Property', 'פּראָפּערטי'],
  'm.property.verified': ['Verified', 'באַשטעטיקט'],
  'm.property.mls': ['MLS', 'MLS'],
  'm.property.exclusivityEnds': ['Exclusivity ends', 'עקסקלוסיוויטעט ענדיקט זיך'],
  'm.property.myTasks': ['My open tasks', 'מײַנע אָפֿענע טאַסקס'],
  'm.property.notFound': ['Property not found', 'פּראָפּערטי נישט געפֿונען'],
  'm.property.people': ['Owner and tenants', 'אייגנטימער און דירה־געבער'],
  'm.property.deals': ['Deals', 'דילס'],
  'm.property.notMine': ['Assigned to another agent', 'צוגעטיילט צו אַן אַנדער אַגענט'],
  'm.settings.title': ['Settings', 'אײַנשטעלונגען'],
  'm.settings.language': ['Language', 'שפּראַך'],
  'm.settings.theme': ['Theme', 'טעמע'],
  'm.settings.light': ['Light', 'ליכטיק'],
  'm.settings.dark': ['Dark', 'טונקל'],
  'm.settings.recordingOn': ['Recording on', 'רעקאָרדינג אָן'],
  'm.settings.recordingOff': ['Recording off', 'רעקאָרדינג אויס'],
  'm.settings.recordingBody': ['Set by the office on the web platform. Calls routed through the platform may be recorded and transcribed.', 'באַשטימט פֿון דער אָפֿיס אויף דער וועב פּלאַטפֿאָרמע. רופֿן דורך דער פּלאַטפֿאָרמע קענען ווערן רעקאָרדירט און טראַנסקריבירט.'],
  'm.settings.push': ['Push notifications', 'פּוש־נאָטיפֿיקאַציעס'],
  'm.settings.terms': ['Terms and conditions', 'באַדינגונגען'],
  'm.settings.privacy': ['Privacy policy', 'פּריוואַטקייט פּאָליסי'],
  'm.settings.deleteAccount': ['Delete account', 'אויסמעקן אַקאַונט'],
  'm.settings.deleteBody': ['To delete your account, ask your administrator.', 'כדי אויסצומעקן אײַער אַקאַונט, פרעגט אײַער אַדמיניסטראַטאָר.'],
  'm.settings.version': ['Version', 'ווערסיע'],
  'm.settings.signedInAs': ['Signed in as', 'אײַנגעלאָגט ווי'],
  'm.settings.logoutConfirm': ['Log out of Blooming Agent?', 'אויסלאָגן פֿון Blooming Agent?'],
  'm.common.retry': ['Retry', 'נאָכאַמאָל'],
  'm.common.somethingWrong': ['Something went wrong', 'עפּעס איז שיעף געגאַנגען'],
  'm.common.couldNotLoad': ['Could not load this screen.', 'מען האָט נישט געקענט לאָדן דעם סקרין.'],
  'm.common.never': ['Never', 'קיינמאָל'],
  'm.common.me': ['Me', 'איך'],
  'm.common.search': ['Search', 'זוכן'],
  'm.common.done': ['Done', 'פֿאַרטיק'],
  'm.common.back': ['Back', 'צוריק'],
  'm.common.at': ['at', 'אום'],
  'm.common.and': ['and', 'און'],
  'm.common.undo': ['Undo', 'צוריקציִען'],
  'm.common.open': ['Open', 'עפענען'],
  'm.common.cancel': ['Cancel', 'אַנולירן'],
  'm.common.optional': ['Optional', 'אָפּציאָנעל'],
  // property fields
  'm.property.price': ['Price', 'פּרײַז'],
  'm.property.beds': ['Beds', 'שלאָפצימערן'],
  'm.property.baths': ['Baths', 'באָדצימערן'],
  'm.property.sqft': ['Sq ft', 'סקווער פיס'],
  'm.property.yearBuilt': ['Year built', 'יאָר געבויט'],
  'm.property.lotSize': ['Lot size', 'לאַט גרייס'],
  'm.property.taxes': ['Taxes', 'שטײַערן'],
  'm.property.type': ['Type', 'סאָרט'],
  'm.property.owner': ['Owner', 'באַזיצער'],
  'm.property.tenants': ['Tenants', 'דינגערס'],
  'm.property.noPhotos': ['No photos yet', 'נאָך קיין בילדער'],
  'm.property.daysLeft_one': ['{{count}} day left', 'נאָך {{count}} טאָג'],
  'm.property.daysLeft_other': ['{{count}} days left', 'נאָך {{count}} טעג'],
  'm.property.ended': ['Ended', 'געענדיקט'],
  // investor profile
  'm.profile.aiNotes': ['AI profile notes', 'AI פּראָפיל נאָטיצן'],
  'm.profile.learnedFrom.call': ['Learned from a call', 'געלערנט פון אַ רוף'],
  'm.profile.learnedFrom.sms': ['Learned from SMS', 'געלערנט פון SMS'],
  'm.profile.learnedFrom.email': ['Learned from email', 'געלערנט פון אימעיל'],
  'm.profile.learnedFrom.manual': ['Added manually', 'צוגעלייגט מאַנועל'],
  'm.profile.budget': ['Budget', 'בודזשעט'],
  'm.profile.strategy': ['Strategy', 'סטראַטעגיע'],
  'm.profile.financing': ['Financing', 'פינאַנצירונג'],
  'm.profile.locations': ['Locations', 'געגנטן'],
  'm.profile.propertyTypes': ['Property types', 'פּראָפּערטי סאָרטן'],
  'm.profile.timing': ['Timing', 'צײַט-ראַם'],
  'm.profile.pastPurchases': ['Past purchases', 'פריערדיקע קויפן'],
  'm.profile.noInvestor': ['No investor profile', 'קיין אינוועסטאָר פּראָפיל'],
  'm.profile.noNotes': ['No notes yet', 'נאָך קיין נאָטיצן'],
  // deals
  'm.deal.stage': ['Stage', 'שטאַפּל'],
  'm.deal.price': ['Price', 'פּרײַז'],
  'm.deal.commission': ['Commission', 'קאָמישאָן'],
  'm.task.noAttachments': ['No attachments', 'קיין צוגעלייגטע פײַלן'],
  'm.task.origin.rule': ['Created by rule: {{name}}', 'געשאַפן דורך כּלל: {{name}}'],
  'm.task.origin.user': ['Created by a user', 'געשאַפן דורך אַ באַניצער'],
  'm.task.origin.ai': ['Suggested by the assistant', 'פאָרגעשלאָגן דורכן אַסיסטענט'],
  'm.task.contactChip': ['Contact', 'קאָנטאַקט'],
  'm.task.propertyChip': ['Property', 'פּראָפּערטי'],
  'm.task.dealChip': ['Deal', 'דיל'],
  'm.lang.en': ['English', 'ענגליש'],
  'm.lang.yi': ['ייִדיש', 'ייִדיש'],
};
// Task types follow the web platform (seed/task_types.json), not the older review sheet.
for (const k of Object.keys(en)) if (k.startsWith('enum.taskType.')) { delete en[k]; delete yi[k]; }
Object.assign(m, {
  'enum.taskType.call': ['Call', 'רופֿן'],
  'enum.taskType.follow_up': ['Follow-up', 'נאָכפֿאָלגן'],
  'enum.taskType.review': ['Review', 'איבערקוקן'],
  'enum.taskType.approve': ['Approve', 'באַשטעטיקן'],
  'enum.taskType.one_off': ['To-do', 'צו טאָן'],
  'enum.taskType.meeting': ['Meeting', 'באַגעגעניש'],
});
// Word lists owned by the web platform: they replace the review sheet's older ones.
function fromWeb(prefix, words) {
  for (const o of [en, yi, m]) for (const k of Object.keys(o)) if (k.startsWith(`${prefix}.`)) delete o[k];
  for (const [k, pair] of Object.entries(words)) m[`${prefix}.${k}`] = pair;
}
// seed/choices.json contact_type
fromWeb('enum.contactRole', {
  "seller": ["Seller", "פֿאַרקויפֿער"],
  "buyer": ["Buyer", "קונה"],
  "buyers_agent": ["Buyer's agent", "קונה'ס אַגענט"],
  "vendor": ["Vendor", "ליפֿערער"],
  "tenant": ["Tenant", "דירה-נעמער"],
  "investor": ["Investor", "אינוועסטאָר"],
  "renter": ["Renter", "מיטער"],
  "property_manager": ["Property manager", "פּראָפּערטי מענעדזשער"],
});
// seed/sources.json
fromWeb('enum.source', {
  "fsbo_sign": ["FSBO sign", "FSBO שילד"],
  "referral": ["Word of mouth / referral", "רעפֿעראַל"],
  "expired": ["Expired listing", "אויסגעלאָפֿענע ליסטינג"],
  "long_tenure": ["Long tenure", "לאַנגע וווינונג"],
  "map_extraction": ["Map extraction", "מאַפּע אויסצוג"],
  "website": ["Website", "וועבזײַטל"],
  "cold_call": ["Cold call", "קאַלטער רוף"],
  "address_list": ["Address list", "אַדרעס ליסטע"],
  "manual": ["Manual entry", "מאַנועל"],
  "import": ["Import", "אימפּאָרט"],
});
// seed/choices.json contact_languages
fromWeb('m.contact.lang', {
  "en": ["English", "ענגליש"],
  "yi": ["Yiddish", "ייִדיש"],
  "he": ["Hebrew", "העברעיש"],
  "es": ["Spanish", "שפּאַניש"],
  "ru": ["Russian", "רוסיש"],
});
// seed/pipelines.json deal stages
fromWeb('stages', {
  "deal.interested": ["Interested", "אינטערעסירט"],
  "deal.showing": ["Showing", "באַווײַזונג"],
  "deal.offer": ["Offer", "אָפֿערטע"],
  "deal.accepted": ["Accepted", "אָנגענומען"],
  "deal.memorandum": ["Memorandum & attorneys", "מעמאָראַנדום און אַדוואָקאַטן"],
  "deal.contract_signing": ["Contract signing", "קאָנטראַקט אונטערשרײַבן"],
  "deal.under_contract": ["Under contract", "אונטער קאָנטראַקט"],
  "deal.prepare_closing": ["Prepare closing", "צוגרייטן דעם קלאָוזינג"],
  "deal.closed": ["Closed", "פֿאַרמאַכט"],
  "deal.declined": ["Declined", "אָפּגעזאָגט"],
  "deal.fell_through": ["Fell through", "דורכגעפֿאַלן"],
});
fromWeb('enum.dealType', {}); // the web has no deal types
// seed/choices.json mls_standard_status
fromWeb('enum.propertyStatus', {
  "active": ["Active", "אַקטיוו"],
  "active_under_contract": ["Active under contract", "אַקטיוו אונטער קאָנטראַקט"],
  "pending": ["Pending", "וואַרט"],
  "closed": ["Closed", "פֿאַרמאַכט"],
  "withdrawn": ["Withdrawn", "צוריקגעצויגן"],
  "expired": ["Expired", "אויסגעגאַנגען"],
  "canceled": ["Canceled", "אָפּגערופֿן"],
  "hold": ["On hold", "אויף האַלט"],
  "coming_soon": ["Coming soon", "קומט באַלד"],
});
// seed/choices.json property_types
fromWeb('enum.propertyType', {
  "single_family": ["Single family", "איין פֿאַמיליע"],
  "single_family_accessory": ["Single family with accessory apartment", "איין פֿאַמיליע מיט אַ דירה"],
  "two_family": ["Two family", "צוויי פֿאַמיליע"],
  "multi_family": ["Multi family", "מערערע פֿאַמיליעס"],
  "condo": ["Condo", "קאָנדאָ"],
  "townhouse": ["Townhouse", "טאַונהויז"],
  "land": ["Land", "לאַנד"],
});
// seed/choices.json task_priority
fromWeb('enum.priority', {
  "high": ["High", "הויך"],
  "normal": ["Normal", "נאָרמאַל"],
  "low": ["Low", "נידעריק"],
});
// Align mobile-only Yiddish with the web glossary (no rafe dot, אויפגאַבע for task, etc.).
const glossaryFixes = [
  ['נײַער טאַסק', 'נײַע אויפגאַבע'],
  ['נאָכפֿאָלג־טאַסק', 'נאָכפאָלג אויפגאַבע'],
  ['טאַסקס', 'אויפגאַבן'],
  ['טאַסק', 'אויפגאַבע'],
  ['דירה־געבער', 'דינגערס'],
  ['אייגנטימער', 'באַזיצער'],
  ['סײַ ווי פֿאַרטיק מאַכן', 'סײַ ווי ענדיקן'],
];
function alignYi(s) {
  let out = s.replace(/\u05BF/g, '');
  for (const [from, to] of glossaryFixes) out = out.split(from.replace(/\u05BF/g, '')).join(to.replace(/\u05BF/g, ''));
  return out;
}
for (const [k, [e, y]] of Object.entries(m)) {
  en[k] = e;
  yi[k] = alignYi(y);
}

const out = path.resolve(__dirname, '../src/i18n');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'en.json'), JSON.stringify(en, null, 2) + '\n');
fs.writeFileSync(path.join(out, 'yi.json'), JSON.stringify(yi, null, 2) + '\n');
console.log(`wrote ${Object.keys(en).length} keys from ${path.basename(csvPath)}`);
