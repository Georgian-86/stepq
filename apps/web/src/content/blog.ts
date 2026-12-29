import type { PikoMood } from '@stepq/brand';

export interface BlogFaq {
  question: string;
  answer: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  seoTitle: string;
  description: string;
  category: 'Phone Tracking' | 'Walking Rewards' | 'Habits & Health' | 'QRuns & Community';
  publishedAt: string;
  updatedAt: string;
  readingTime: string;
  keywords: string[];
  pikoMood: PikoMood;
  coverKicker: string;
  coverAlt: string;
  faqs: BlogFaq[];
  bodyMarkdown: string;
}

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://stepq.in';

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'count-steps-without-smartwatch-india',
    title: 'How to Count Steps Accurately Without a Smartwatch (Android & iPhone Guide for India)',
    seoTitle: 'Count Steps Without a Smartwatch on Phone (India Guide)',
    description:
      'Track steps accurately in India without buying a smartwatch. Learn how phone step sensors work, fix Android battery drops, and keep your walking streak alive.',
    category: 'Phone Tracking',
    publishedAt: '2026-12-29',
    updatedAt: '2026-12-29',
    readingTime: '5 min read',
    keywords: [
      'how to count steps on phone without smartwatch',
      'step counter app without smartwatch India',
      'count indoor steps without smartwatch',
      'accurate step counter Android iPhone',
    ],
    pikoMood: 'cheer',
    coverKicker: 'Phone-only step tracking guide',
    coverAlt:
      'StepQ mascot Piko cheering alongside a phone-only step counting guide for Indian walkers without a smartwatch',
    faqs: [
      {
        question: 'Can an Android phone or iPhone count steps accurately without a smartwatch?',
        answer:
          'Yes, a modern Android phone or iPhone counts everyday steps accurately without a smartwatch as long as you carry it in a pocket near your hip. Its built-in accelerometer and hardware step sensor read your stride rhythm directly, so no fitness band is needed.',
      },
      {
        question: 'Does counting steps on my phone drain battery fast?',
        answer:
          "No, counting steps won't drain your battery quickly provided the app uses your phone's hardware step counter instead of continuous GPS. Built-in step sensors are designed to run quietly in the background at very low power.",
      },
      {
        question: 'Do indoor steps like home pacing or post-dinner shatapavali count without GPS?',
        answer:
          "Yes, indoor steps count without GPS because your phone's native step sensor measures stride motion rather than map coordinates. Pacing on work calls, walking corridors, and doing post-dinner shatapavali all register when your phone stays in your pocket.",
      },
      {
        question: 'Is StepQ live on Google Play or the Apple App Store right now?',
        answer:
          'Not yet. StepQ is currently in pre-launch for Android and iOS in India, with early waitlist signups and custom @username reservations open at stepq.in. StepQ rewards walking consistency with brand coupons, vouchers, and merchandise — not cash or UPI payouts — and is built for daily habit motivation, not medical diagnosis.',
      },
    ],
    bodyMarkdown: `Want to hit 8,000 or 10,000 steps a day without spending ₹3,000 to ₹20,000 on a smartwatch? Good news: you don't need one.

Whether you do morning rounds at your society park or take a post-dinner *shatapavali* stroll, you can count steps on your phone without a smartwatch right from your pocket. Almost every Android phone and iPhone made in the last several years already has motion hardware built for background step tracking.

Still, plenty of walkers try phone tracking for three days and give up. Counts freeze at zero, indoor rounds go missing, or the app quietly stops working the moment battery saver kicks in.

Usually, your phone isn't broken. Most missed steps come down to where you carry your phone and two hidden Android power settings. Fix those, and your phone becomes an accurate step counter on Android or iPhone. And if you want daily goals, friend challenges, and real perks built for phone-only walkers, check out [StepQ's pre-launch India waitlist](/#waitlist).

## How Your Phone Counts Steps Without a Fitness Band

Your phone tracks steps using a tiny low-power motion chip and an **accelerometer**, not by running GPS all day. It reads the bounce and rhythm of your stride, so it logs walking quietly in the background without killing your battery.

### Built-In Step Sensors vs. Continuous GPS

Native step sensors beat GPS-heavy trackers for everyday walking in India because they measure physical stride motion instead of map location. That difference shows up right away:

- **GPS-heavy apps** drain battery fast and routinely fail to **count indoor steps without a smartwatch**. If you pace during long work calls, walk office corridors, do monsoon terrace loops, or walk on a gym treadmill, GPS thinks you stood still.
- **Built-in phone step sensors** catch both indoor and outdoor walks accurately while sipping almost zero extra power.

## Where You Keep Your Phone Changes Your Step Count

Your phone can only count the steps it actually feels. Leave it sitting on your WFH desk while you walk around the flat, and those steps won't show up.

### Best Placement for Accuracy

- **Front trouser, jeans, or track-pant pocket:** Hands down the best spot. Your leg and hip movement gives the accelerometer a crisp, reliable stride signal every time you step forward.
- **Snug waist pouch or running belt:** Ideal for morning walks when shorts or joggers have shallow pockets and a heavy phone keeps bouncing around.

### Habits That Undercount Your Steps

- **Loose handbags and padded backpacks:** Toss your phone inside a tote bag or laptop backpack and the padding muffles half your motion, especially gentler indoor steps.
- **Holding your phone dead still:** Pushing a supermarket trolley with locked hands, or holding your phone steady at eye level while reading, dampens the rhythm your sensor looks for.
- **Leaving it behind for "quick" errands:** A chai break downstairs, a five-minute *kirana* run, or pacing through the kitchen easily adds 1,000+ daily steps, as long as your phone comes with you in your pocket.

## Why Android Phones Stop Counting Steps (And How to Fix It)

iPhones usually track native steps smoothly out of the box. On Android in India, aggressive battery savers are the biggest reason step counts stall mid-day, because popular phones from Xiaomi, Redmi, POCO, Realme, Vivo, iQOO, OnePlus, and Samsung often pause background apps as soon as you lock your screen.

Two quick settings changes fix this for good.

### 1. Allow Motion & Physical Activity Permissions

- **iPhone (iOS):** Open **Settings > Privacy & Security > Motion & Fitness** and switch on **Fitness Tracking**, plus access for your step app.
- **Android:** Go to **Settings > Apps**, pick your step tracker, tap **Permissions**, and allow **Physical activity** so the app can read your hardware step counter.

### 2. Exempt Your Step App From Battery Optimization

Menu names vary slightly across Android brands, but the fix takes less than a minute:

- Long-press your step app icon and tap **App info > Battery** (or **Battery usage**).
- Switch it from *Optimized* or *Restricted* to **Unrestricted** (or **No restrictions**).
- On Xiaomi, Redmi, POCO, or Realme phones, keep **Autostart** switched on in App info so tracking restarts automatically after a reboot.

### 3. Expect Honest Filtering

Modern pedometers filter out casual hand waves and desk taps. A bumpy auto-rickshaw ride or rough bus commute can still add a few stray counts on older sensors, so carrying your phone in your pocket during actual walks gives you the cleanest daily baseline.

## Best Smartwatch-Free Options on Android & iPhone in India

If you want a step counter app without a smartwatch in India today, each current option has a clear trade-off:

- **Apple Health (iPhone) & Google Fit / Health Connect (Android):** Free, accurate with native phone sensors, and solid indoors or outdoors. The catch is motivation: plain bar charts rarely keep people walking past week two.
- **Minimalist pedometers (like StepsApp or Pacer):** Neat home-screen widgets and daily step rings if you only want raw numbers. Many free versions feel purely solo or push paid subscriptions early.
- **Traditional "Walk & Earn" apps (like StepSetGo or Sweatcoin):** Well known in India, though walkers regularly complain about forced video-ad loops, Pro paywalls, or GPS tracking that skips indoor steps and drains battery.

Most everyday walkers get stuck choosing between dry default counters and ad-heavy reward apps. That gap is why so many people want something simpler and more social.

## Building a Phone-Only Habit That Sticks: Meet StepQ (Pre-Launch)

Let's be honest: staring at a bare step counter rarely gets you out the door after a long day. What actually keeps you moving is a clear daily goal, a bit of fun, and friends on the same streak.

That's what [**StepQ**](/) is built for. Launching soon in India on **Android and iOS**, StepQ starts from one simple rule: **your phone is enough.**

- **Built-in phone counting, zero wearable needed:** StepQ tracks steps in the background using your phone's built-in step counter, whether you're in a park, on a treadmill, or walking around home.
- **Goals built for Indian routines:** Pick daily targets from **5,000 to 12,000+ steps**, build your daily **StepQ Score**, and stay hydrated with **water intake reminders**.
- **Meet Piko:** StepQ's interactive mascot (*"Piko pays you to walk"*) celebrates milestones with **real-world brand coupons, vouchers, and merchandise** on the reward wall. Honest habit rewards, with zero fake "instant UPI cash" promises.
- **Walk with friends & QRuns:** Join friend and group challenges or meet fellow walkers at **QRuns**, StepQ's community walking meetups in Mumbai across Marine Drive, Carter Road, Shivaji Park, and Juhu.
- **Privacy first:** Built in alignment with **India's DPDP Act 2023**, StepQ never sells your personal data or uses your step activity for targeted ads. See our [privacy policy](/privacy) for full details.

Ready to make tomorrow's steps count? Slip your phone in your pocket, fix those two battery settings once, and [reserve your StepQ @username on the waitlist](/#waitlist).`,
  },
  {
    slug: 'walk-and-earn-apps-india',
    title: 'Walk and Earn Apps in India: What Actually Works (No Fake Cash Claims)',
    seoTitle: 'Walk and Earn Apps in India: StepSetGo Alternatives',
    description:
      'Can walk and earn apps in India really pay UPI cash? Compare StepSetGo alternatives, spot ad-loop red flags, and meet StepQ for honest perks and privacy.',
    category: 'Walking Rewards',
    publishedAt: '2026-12-29',
    updatedAt: '2026-12-29',
    readingTime: '6 min read',
    keywords: [
      'walk and earn apps in India',
      'apps that pay you to walk India',
      'StepSetGo alternative India',
      'apps like StepSetGo',
    ],
    pikoMood: 'happy',
    coverKicker: 'Honest walk & earn breakdown',
    coverAlt:
      'StepQ mascot Piko smiling alongside an honest comparison guide to walk and earn apps in India',
    faqs: [
      {
        question: 'Do walk and earn apps in India actually pay real UPI cash?',
        answer:
          'No legitimate walking app in India sends a monthly salary or direct UPI income for daily steps. Genuine apps fund rewards through brand partnerships — coupons, vouchers, and merchandise — so treat step rewards as habit motivation, not cash earnings.',
      },
      {
        question: 'What is a good StepSetGo alternative in India without heavy video ads?',
        answer:
          'If you are tired of forced video-ad loops and paywalled perks, StepQ is an upcoming Android and iOS alternative built around native phone step counting and honest brand perks. Currently in pre-launch at stepq.in, it combines Piko milestone rewards (coupons, vouchers, and merch) with friend challenges and zero ad-tracking cookies.',
      },
      {
        question: 'Can walk and earn apps count indoor steps without a smartwatch?',
        answer:
          "Yes, provided the app reads your phone's built-in hardware step sensor instead of relying on outdoor GPS. Keep your phone in your pocket, and call pacing, office corridors, gym treadmills, and post-dinner shatapavali all register without a smartwatch.",
      },
      {
        question: 'Is StepQ available to download right now, and how does it handle privacy?',
        answer:
          "StepQ is currently in pre-launch for Android and iOS (not live on Google Play or the Apple App Store yet), with waitlist signups and custom @username reservations open at stepq.in. It aligns with India's DPDP Act 2023 — never selling personal data or using step activity for targeted ads, running with zero ad-tracking cookies, and built for daily habit motivation rather than medical diagnosis.",
      },
    ],
    bodyMarkdown: `**No legitimate walk and earn app in India deposits a monthly salary or direct UPI cash for your steps.** Genuine platforms fund rewards through brand partnerships, which means discount coupons, vouchers, and merchandise — not rent money.

Search for **walk and earn apps in India** and half your feed still pretends pacing your flat will pay your Wi-Fi bill. Drop that myth first. Nobody prints rupees because you walked down to the *kirana* store. Once you skip the fake-cash bait, sorting through **apps that pay you to walk in India** gets much simpler: spot the ad traps early, see how the big names actually treat phone walkers, and look for a **StepSetGo alternative in India** that respects your battery and time.

## 4 Red Flags in "Get Paid to Walk" Apps

Most disappointing step apps fail for the same four reasons: forced video ads, shifting payout rules, indoor GPS drain, and noisy ad trackers. If you spot any of these in week one, save your storage space.

### 1. Forced Video-Ad Loops

If an app makes you tap treasure chests and sit through full-screen video ads just to claim coins you already walked for, uninstall it. You went for a morning walk, not a side gig watching mobile game commercials.

### 2. Impossible Payout Bars & Moving Goalposts

One of the loudest complaints on Indian fitness forums is the moving finish line: free products quietly disappear, coins lose value over time, and decent perks get pushed behind paid Pro tiers. Always check recent 1-star Play Store reviews before trusting an app's reward wall.

### 3. Indoor GPS Drain

Apps that rely on continuous outdoor GPS chew through phone battery fast and go blind the moment you step indoors. Half of everyday Indian walking happens inside anyway — pacing on office calls, taking monsoon terrace loops, hitting a gym treadmill, or doing post-dinner *shatapavali* — so GPS-only trackers miss the effort you actually put in.

### 4. Invasive Tracking & Data Selling

Before granting background location or health access, check who else gets to see it. Plenty of "free" trackers pack third-party ad cookies and vague privacy clauses because your movement data is the real product.

## Popular Walk-and-Earn Apps in India Compared (Honest Snapshot)

Across Play Store reviews and \`r/Fitness_India\` threads, **apps like StepSetGo**, Sweatcoin, Growfitter, and CashWalk all come with clear trade-offs — usually heavy video ads, paywalled catalogs, or missed indoor steps. None replace real income, so the difference comes down to how much friction you're willing to put up with.

| App | Core Tracking & Model | Reward Style | Common Friction Reported by Users |
| :--- | :--- | :--- | :--- |
| **StepSetGo (SSG)** | Step-based tracker popular across India | Bazaar & "Deal Buddies" discount coupons | Walkers on \`r/Fitness_India\` and store reviews flag free items shifting to discount-only coupons, weaker coin value, Pro paywalls, and heavy ad load. |
| **Sweatcoin** | Global walk-to-earn & SWEAT crypto app | In-app rewards & SWEAT crypto | Criticized in India for outdoor GPS verification that skips indoor and treadmill steps while draining battery, plus shipping limits and crypto-tax friction. |
| **Growfitter** | Active Days, step targets & quizzes | Gadget & partner reward goals | Users report steep point thresholds for top gadgets and ad-supported loops on free accounts. |
| **CashWalk** | Daily step-to-coin tracker | Coin-chest rewards | Forces you to tap chests and watch video ads just to claim coins you already earned. |

If your current step counter drops counts mid-day because of aggressive Android battery savers, fix that part first. Our guide on [how to count steps on your phone without a smartwatch](/blog/count-steps-without-smartwatch-india) covers pocket placement and the two phone settings that stop background drops, or you can take an early look at [StepQ's pre-launch India waitlist](/#waitlist).

## How Honest Walking Rewards Should Work

A fair walking app treats brand perks as a fun bonus for consistency rather than fake income, while keeping battery drain low and user privacy intact. When the pitch is honest and the app feels good to open, you actually stick with it past week two.

Most people don't quit walking because free cash failed to hit their bank account. They quit because staring at a bare pedometer chart alone gets boring fast, and ad-stuffed reward apps turn a simple habit into a chore.

Honest walking rewards keep three things straight:

- **Perks, not paychecks:** Brand coupons, vouchers, and merchandise work best when nobody pretends they're a salary. Hit a milestone, pick up something useful, and keep moving.
- **Small daily nudges over dry numbers:** Picking an achievable daily goal, remembering to drink water, and walking with friends does far more for consistency than staring at a lonely graph.
- **Your step data isn't ad bait:** A daily walk belongs to you, not third-party ad brokers.

## Meet StepQ: A Cleaner StepSetGo Alternative in Pre-Launch

[**StepQ**](/) is an upcoming walking app for Indian Android and iPhone users built without video-ad chests, indoor GPS drain, or fake UPI promises. It is currently in **pre-launch** (not live on Google Play or the Apple App Store yet), with waitlist signups and custom \`@username\` reservations open on [stepq.in](/#waitlist).

Instead of copying ad-heavy reward loops, we built StepQ around what phone-only walkers in India actually deal with every day:

- **Phone-only counting, zero smartwatch needed:** StepQ uses your phone's built-in hardware step counter instead of continuous outdoor GPS. Society park rounds, metro commutes, indoor pacing, treadmills, and post-dinner *shatapavali* count automatically from your pocket. *(See how phone motion chips work in our guide to [counting steps without a smartwatch](/blog/count-steps-without-smartwatch-india).)*
- **Daily StepQ Score and water reminders:** Pick a realistic target from **5,000 to 12,000+ steps**, build your daily **StepQ Score**, and get **water intake reminders** so hydration doesn't get forgotten between meetings or classes.
- **Walk with Piko:** Interactive mascot **Piko** (*"Piko pays you to walk"*) celebrates milestones with **brand coupons, vouchers, and merchandise** on the reward wall. Zero crypto complexity, zero forced video-ad loops, and zero fake UPI cash claims.
- **Friend challenges and Mumbai QRuns:** Team up for weekly or monthly challenges with friends, or join **QRuns**, StepQ's community walking meetups in Mumbai at Marine Drive, Carter Road, Shivaji Park, and Juhu.
- **DPDP Act 2023 privacy:** Built in alignment with **India's DPDP Act 2023**, StepQ never sells personal data or uses step and health activity for targeted ads, and \`stepq.in\` runs with zero advertising or third-party tracking cookies. See our [privacy policy](/privacy) for full details.

*(Note: StepQ is built for daily habit motivation, not medical advice or diagnosis.)*

Want honest walking perks without the ad clutter or fake-cash hype? Lock your handle early and [join the StepQ waitlist](/#waitlist).`,
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
