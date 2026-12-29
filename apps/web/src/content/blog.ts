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
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
