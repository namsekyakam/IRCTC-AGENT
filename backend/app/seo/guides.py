"""
Travel guides. Facts were checked on the date in UPDATED against the sources listed
under each guide. When a rule changes, update the text, the sources and UPDATED together.
"""

from typing import Dict, List, NamedTuple, Tuple

UPDATED = "2026-12-13"
UPDATED_TEXT = "13 December 2026"


class Guide(NamedTuple):
    slug: str
    title: str
    h1: str
    description: str
    body: str
    sources: List[Tuple[str, str]]
    related: List[str]


# Sources used across guides ---------------------------------------------------------------
SRC_CC08 = ("Railway Board, Commercial Circular No. 08 of 2025: Modification in the Tatkal scheme (10 June 2025)",
            "https://indianrailways.gov.in/railwayboard/uploads/directorate/traffic_comm/Comm_Cir_2025/CC%2008%20of%202025.pdf")
SRC_PIB_2026 = ("Press Information Bureau: Indian Railways announces five new reforms under 'Reform Express' (24 March 2026)",
                "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2244597")
SRC_AIR_2026 = ("News On AIR: Railways Minister launches five reforms (24 March 2026)",
                "https://www.newsonair.gov.in/railways-minister-ashwini-vaishnaw-launches-five-reforms-in-railways-52-reforms-in-52-weeks-drive")
SRC_BS_2026 = ("Business Standard: Indian Railways revises ticket cancellation rules (25 March 2026)",
               "https://www.business-standard.com/finance/personal-finance/indian-railways-revises-ticket-cancellation-rules-check-new-refund-rates-126032500385_1.html")
SRC_REFUND_2015 = ("IRCTC: Refund rules and TDR filing (Railway Passengers (Cancellation of Ticket and Refund of Fare) Rules, 2015)",
                   "https://contents.irctc.co.in/en/RefundCancellationRules.pdf")
SRC_GAZ_2026 = ("Gazette of India G.S.R. 41(E), Refund Rules amendment for Vande Bharat Sleeper and Amrit Bharat II (16 January 2026)",
                "https://gazettetracker.com/g/CG-DL-E-17012026-269409")
SRC_CHART_2025 = ("Daily Excelsior (PTI): Reservation charts at 9 pm for next-day 5 am to 2 pm trains, 8 hours in advance for others (3 July 2025)",
                  "https://www.dailyexcelsior.com/now-reservation-charts-at-9-pm-for-next-day-5-am-2-pm-trains-8-hours-in-advance-for-others/")
SRC_AIR_15MIN = ("News On AIR: General ticket booking online only for Aadhaar-verified users in the first 15 minutes (15 September 2025)",
                 "https://www.newsonair.gov.in/railways-to-allow-general-ticket-booking-online-only-for-aadhaar-verified-users-during-first-15-minutes-from-next-month")
SRC_AIR_ARP = ("News On AIR: Advance booking window reduced to 60 days from 1 November 2024 (18 October 2024)",
               "https://www.newsonair.gov.in/indian-railways-reduces-advance-ticket-booking-window-to-60-days-effective-from-november-1")
SRC_WL25 = ("Free Press Journal: Indian Railways caps waitlisted tickets at 25% (24 June 2025)",
            "https://www.freepressjournal.in/india/indian-railways-caps-waitlisted-tickets-at-25-per-coach-to-tackle-reserved-coach-overcrowding")
SRC_SCROLL_CONN = ("Scroll: IRCTC connecting journey booking, how to link two PNRs",
                   "https://scroll.in/announcements/934854/irctc-connecting-journey-booking-how-to-link-two-pnrs-and-other-important-rules")
SRC_SCROLL_TATKAL = ("Scroll: How to book Tatkal e-tickets on IRCTC (charges table)",
                     "https://scroll.in/announcements/933302/scroll_in")
SRC_BS_VIKALP = ("Business Standard: What is the IRCTC Vikalp scheme",
                 "https://business-standard.com/india-news/what-is-irctc-vikalp-scheme-and-how-does-it-help-to-confirm-train-tickets-nc-124102901208_1.html")
SRC_IRCTC = ("IRCTC official website", "https://www.irctc.co.in")


G: List[Guide] = []

G.append(Guide(
    slug="tatkal-booking-time-rules",
    title="Tatkal Booking Time and Rules (2026): How to Be Ready | Safarnama",
    h1="Tatkal booking time and rules, and how to be ready",
    description="Tatkal opens the day before your journey: 10:00 for AC, 11:00 for Sleeper. Aadhaar OTP is now required. Charges, rules and a checklist to book faster.",
    body="""
<p>Tatkal is the last-minute quota on Indian Railways. A share of seats on most trains is held back and opened for booking only one day before the journey. It costs more than a normal ticket, and the good seats go in the first few minutes, so being ready matters more than anything else.</p>

<h2>When Tatkal booking opens</h2>
<ul>
<li><b>AC classes</b> (1A, 2A, 3A, CC, EC, 3E): <b>10:00</b> the day before the journey.</li>
<li><b>Non-AC classes</b> (Sleeper, Second Sitting): <b>11:00</b> the day before the journey.</li>
</ul>
<p>"The day before" is counted from the date the train leaves its <b>first station</b>, not your boarding station. If you board a train at 02:00 on the 15th that left its origin at 18:00 on the 14th, Tatkal opens on the 13th.</p>

<h2>What changed in 2025</h2>
<p>The Railway Board changed the Tatkal scheme in June 2025 (Commercial Circular 08 of 2025):</p>
<ul>
<li>From <b>1 July 2025</b>, only <b>Aadhaar-authenticated</b> users can book Tatkal on the IRCTC website or app.</li>
<li>From <b>15 July 2025</b>, an <b>Aadhaar-based OTP</b> is required to complete a Tatkal booking online. Counter and agent bookings need an OTP sent to the mobile number given at booking.</li>
<li><b>Authorised agents cannot book</b> in the first 30 minutes: 10:00 to 10:30 for AC and 11:00 to 11:30 for non-AC. Those minutes are for people booking for themselves.</li>
</ul>
<p>In March 2026 the Ministry of Railways said it had also added bot detection and removed about 3 crore fake IRCTC accounts.</p>

<h2>What Tatkal costs</h2>
<p>Tatkal adds a charge on top of the normal fare: 10% of the basic fare in Second Sitting and 30% in other classes, within a minimum and maximum per class. The last published limits are:</p>
<table class="tbl"><thead><tr><th>Class</th><th>Minimum</th><th>Maximum</th></tr></thead><tbody>
<tr><td>Second Sitting (2S)</td><td>₹10</td><td>₹15</td></tr>
<tr><td>Sleeper (SL)</td><td>₹90</td><td>₹175</td></tr>
<tr><td>AC Chair Car (CC)</td><td>₹100</td><td>₹200</td></tr>
<tr><td>AC 3 Tier (3A)</td><td>₹250</td><td>₹350</td></tr>
<tr><td>AC 2 Tier (2A)</td><td>₹300</td><td>₹400</td></tr>
<tr><td>Executive (EC)</td><td>₹300</td><td>₹400</td></tr>
</tbody></table>
<p class="small muted">IRCTC shows the exact charge on the payment page; use that figure. Concessions (for example senior citizen) do not apply to Tatkal.</p>

<h2>Rules worth knowing before you book</h2>
<ul>
<li>Up to <b>4 passengers</b> per Tatkal ticket.</li>
<li>A <b>confirmed Tatkal ticket gets no refund</b> if you cancel it. A waitlisted Tatkal ticket is refunded under the normal waitlist rules.</li>
<li>Premium Tatkal (PT) exists on some trains. Its fare rises as seats fill, so check the price before paying.</li>
</ul>

<h2>Checklist: be ready by 09:50 or 10:50</h2>
<ol class="steps">
<li><b>Verify Aadhaar on your IRCTC account</b> well before the day. Without it you cannot book Tatkal online at all.</li>
<li><b>Keep the Aadhaar-linked phone with you</b> for the OTP.</li>
<li><b>Save passengers in your Master List</b> so names, ages and ID details fill in one tap.</li>
<li><b>Decide the train, class and boarding station in advance.</b> Check them on Safarnama the evening before, so you are not comparing trains at 10:01.</li>
<li><b>Have a fast payment method ready</b> (UPI app open, or IRCTC eWallet topped up).</li>
<li><b>Log in a few minutes early</b>, but not too early, as sessions time out.</li>
<li><b>Have a plan B train</b> in case the first one goes waitlisted in seconds.</li>
</ol>

<h2>If Tatkal does not work</h2>
<p>Search the route again with changes allowed. A journey of two trains with confirmed seats often exists when every direct train is full. Safarnama shows these next to the direct trains, and can go up to three or more trains where every one has a seat.</p>
""",
    sources=[SRC_CC08, SRC_PIB_2026, SRC_SCROLL_TATKAL, SRC_IRCTC],
    related=["waitlist-not-confirmed-what-to-do", "confirmed-seat-with-changes", "railway-quotas-explained"],
))

G.append(Guide(
    slug="train-ticket-cancellation-refund-rules",
    title="Train Ticket Cancellation and Refund Rules 2026 (72/24/8 Hours) | Safarnama",
    h1="Train ticket cancellation and refund rules (2026)",
    description="From April 2026, refunds depend on cancelling more than 72, 24 or 8 hours before departure. Flat charges, waitlist and RAC refunds, Tatkal and late trains explained.",
    body="""
<p>Indian Railways changed its cancellation windows in 2026. If you booked trains before, the hours you remember (48, 12 and 4) are no longer right. Here is how it works now.</p>

<h2>Confirmed tickets: the new time windows</h2>
<p>On 24 March 2026 the Ministry of Railways announced that the windows of 48, 12 and 4 hours before departure were moving to <b>72, 24 and 8 hours</b>, rolled out from April 2026:</p>
<table class="tbl"><thead><tr><th>When you cancel</th><th>What you lose</th></tr></thead><tbody>
<tr><td>More than 72 hours before departure</td><td>Only a flat charge per passenger (table below)</td></tr>
<tr><td>72 to 24 hours before</td><td>25% of the fare, at least the flat charge</td></tr>
<tr><td>24 to 8 hours before</td><td>50% of the fare, at least the flat charge</td></tr>
<tr><td>Less than 8 hours before</td><td>No refund</td></tr>
</tbody></table>
<p>The Ministry said the change lines up with charts now being prepared earlier (9 to 18 hours before departure), and that refunds are now processed automatically when you cancel, without filing a TDR for e-tickets.</p>

<h2>Flat cancellation charges per passenger</h2>
<table class="tbl"><thead><tr><th>Class</th><th>Flat charge</th></tr></thead><tbody>
<tr><td>AC First Class, Executive</td><td>₹240 + GST</td></tr>
<tr><td>AC 2 Tier, First Class</td><td>₹200 + GST</td></tr>
<tr><td>AC 3 Tier, AC Chair Car, AC 3 Economy</td><td>₹180 + GST</td></tr>
<tr><td>Sleeper</td><td>₹120</td></tr>
<tr><td>Second Sitting</td><td>₹60</td></tr>
</tbody></table>
<p class="small muted">These amounts are from the 2015 refund rules. News reports on the 2026 change said the per-class flat charges were not changed; IRCTC's cancel screen shows the exact refund before you confirm.</p>

<h2>Waitlisted and RAC tickets</h2>
<ul>
<li>Cancelling a waitlisted or RAC ticket costs a small clerkage charge (₹60 per passenger, plus GST in AC classes, under the 2015 rules).</li>
<li>If an e-ticket is <b>still fully waitlisted when the chart is prepared</b>, the passengers are dropped from the chart and the money goes back to your payment account automatically, minus clerkage. You cannot travel in a reserved coach on it.</li>
</ul>

<h2>Tatkal tickets</h2>
<p>A <b>confirmed Tatkal ticket is not refunded</b> when you cancel it. Waitlisted Tatkal tickets follow the waitlist rules above.</p>

<h2>When the railway is at fault</h2>
<ul>
<li><b>Train late by more than 3 hours at your boarding station</b> and you do not travel: full refund with no cancellation charge, as long as you cancel or file a TDR before the train actually leaves.</li>
<li><b>Train cancelled:</b> full refund. E-tickets are refunded automatically.</li>
<li><b>Missed a connecting train because the first one was late:</b> see the <a href="/guides/connecting-journey-two-trains">connecting journey guide</a>. The tickets need to be linked.</li>
</ul>

<h2>Newer trains have their own rules</h2>
<p>A January 2026 amendment set stricter charges for <b>Vande Bharat Sleeper</b> confirmed tickets: 25% if you cancel more than 72 hours before, 50% between 72 and 8 hours, and nothing under 8 hours. Reserved <b>Amrit Bharat II</b> tickets follow the same rules.</p>

<h2>Tips</h2>
<ul>
<li>Plans unsure? Cancel more than 72 hours ahead, when you lose only the flat charge.</li>
<li>For a trip you may not take, a waitlisted ticket costs little to cancel.</li>
<li>From April 2026 you can also change your boarding station up to 30 minutes before departure instead of cancelling. See <a href="/guides/boarding-station-change">changing your boarding station</a>.</li>
</ul>
""",
    sources=[SRC_PIB_2026, SRC_AIR_2026, SRC_BS_2026, SRC_REFUND_2015, SRC_GAZ_2026],
    related=["train-late-refund-tdr", "boarding-station-change", "chart-preparation-explained"],
))

G.append(Guide(
    slug="connecting-journey-two-trains",
    title="Why Book Two Trains as One Connecting Journey (Linked PNR) | Safarnama",
    h1="Why to book two trains as one connecting journey",
    description="Linking two PNRs on IRCTC protects you if the first train is late. How connecting journey booking works, the rules, and how much time to leave between trains.",
    body="""
<p>When no single train has a seat, two trains often do: one to a big junction, another onward. Safarnama finds these journeys. But how you <b>book</b> them matters. Book them as a <b>connecting journey</b> on IRCTC, so the two tickets are linked.</p>

<h2>What a connecting journey is</h2>
<p>IRCTC lets you link a second ticket to a first one when the second train starts from the station where the first one ends. The two PNRs are then treated as one trip for refund purposes.</p>

<h2>Why it matters: the late-train problem</h2>
<p>Trains run late. If your first train arrives after your second train has left, two separate tickets mean the second one is simply a missed train. With <b>linked PNRs</b>, the refund rules give you a way to get money back for the second ticket. Under the 2015 refund rules, a TDR had to be filed within three hours of the first train's actual arrival. In March 2026 the Ministry of Railways said TDR filing is no longer needed for e-ticket cancellations and refunds are automatic, so check your IRCTC booking history for the current option if this happens.</p>

<h2>How to book it on IRCTC</h2>
<ol class="steps">
<li>Book the first train as normal.</li>
<li>For the second train, open the IRCTC menu and choose <b>Connecting Journey Booking</b>.</li>
<li>Pick the second train and enter the first ticket's PNR. The passenger details fill in automatically.</li>
</ol>

<h2>Rules to know</h2>
<ul>
<li>The first train's arrival station must be the second train's departure station.</li>
<li>The same passengers must be on both tickets.</li>
<li>The first ticket should be confirmed or partly confirmed.</li>
<li>The gap between the trains can be from 1 minute up to 5 days.</li>
<li>Tatkal, Premium Tatkal and foreign tourist tickets cannot be linked this way.</li>
<li>Linked tickets cannot use Vikalp or a boarding-station change, and cancelling part of one de-links it.</li>
</ul>
<p class="small muted">These rules come from IRCTC's description of the feature; check the booking screen, which applies the current rules.</p>

<h2>How much time to leave between trains</h2>
<ul>
<li><b>At least 1 hour</b> at the same station, if both trains are short and punctual.</li>
<li><b>2 to 4 hours</b> if the first train covers a long distance or runs at night, when delays build up.</li>
<li><b>More time</b> if you must change stations in a city (for example arriving at Old Delhi and leaving from New Delhi). Safarnama marks these as different-station transfers.</li>
</ul>

<h2>Is it worth it?</h2>
<p>Usually, yes. A connecting journey with two confirmed seats is a guaranteed place to sit and sleep. A waitlisted direct ticket may never clear, and passengers with waitlisted tickets are not allowed in reserved coaches. The trade-off is a longer trip and one change.</p>
<p>On Safarnama, search any route and look at the <b>1 change</b> results. Every connecting journey shows the wait at the junction and whether both trains had seats.</p>
""",
    sources=[SRC_SCROLL_CONN, SRC_REFUND_2015, SRC_PIB_2026, SRC_IRCTC],
    related=["confirmed-seat-with-changes", "waitlist-not-confirmed-what-to-do", "same-train-split-tickets"],
))

G.append(Guide(
    slug="waitlist-not-confirmed-what-to-do",
    title="Waitlist Not Confirmed? What to Do Next (2026) | Safarnama",
    h1="What to do when your waitlisted ticket does not confirm",
    description="Waitlisted ticket not cleared? Your money comes back automatically. Here are the real options: connecting trains, Tatkal, Vikalp, nearby stations and buses.",
    body="""
<p>A waitlisted ticket is a place in a queue, not a seat. If enough people ahead of you cancel, you move up to RAC and then to a confirmed berth. If not, the ticket stays waitlisted when the chart is made. Here is what happens and what you can do.</p>

<h2>What happens to a waitlisted ticket at charting</h2>
<ul>
<li>An <b>e-ticket that is still fully waitlisted</b> when the first chart is prepared is cancelled. The money returns to your payment account automatically, minus a small clerkage charge.</li>
<li>You <b>cannot board a reserved coach</b> with it.</li>
<li>Since June 2025, waitlists are capped at 25% of a class's capacity, so very long waitlists are no longer sold. A low number still does not guarantee a seat.</li>
</ul>

<h2>Know early: charts are prepared sooner now</h2>
<p>Since 2025, the first chart for trains leaving between 05:00 and 14:00 is prepared by 21:00 the night before, and about 8 hours ahead for other trains. So you find out the night before or in the morning, which leaves time for plan B. See <a href="/guides/chart-preparation-explained">how chart preparation works</a>.</p>

<h2>Your options, best first</h2>
<ol class="steps">
<li><b>Look for a connecting journey with confirmed seats.</b> Two trains through a big junction often have seats when the direct trains do not. On Safarnama, search the route and open the <b>1 change</b> results. Set Max trains to 3 for even more options.</li>
<li><b>Try Tatkal</b> the day before: AC at 10:00, Sleeper at 11:00, with an Aadhaar-verified IRCTC account. <a href="/guides/tatkal-booking-time-rules">Tatkal checklist</a>.</li>
<li><b>Check current booking after the chart.</b> Seats left empty after the first chart are sold until shortly before departure.</li>
<li><b>Try a nearby boarding or arrival station.</b> A train full from your city may have seats from the next big stop, or to a later stop past your destination.</li>
<li><b>Same-train split.</b> Sometimes the same train has seats on parts of your route; two tickets can cover it. See <a href="/guides/same-train-split-tickets">split tickets</a>.</li>
<li><b>Mix in a bus.</b> Safarnama's Train + Bus tab combines trains with government bus timetables for the last stretch.</li>
</ol>

<h2>Next time: opt for Vikalp</h2>
<p>When you book a waitlisted ticket, IRCTC offers <b>Vikalp</b>. If you opt in, you can be moved to another train on the same route (within a window after your original train) that has seats. Once moved, you cannot go back to the original train, and a seat is not guaranteed.</p>

<h2>How to judge a waitlist number</h2>
<p>The number alone means little: WL 20 on a train with many cancellations can clear while WL 5 on a festival train does not. Safarnama shows the confirmation chance published by its data source next to each waitlisted class. Use it as a rough guide, and keep a backup plan if the chance is not high.</p>
<p>Also check the <b>type</b> of waitlist (GNWL, RLWL, PQWL, TQWL), which affects how likely it is to clear. See <a href="/guides/waitlist-types-gnwl-rlwl-pqwl">waitlist types</a>.</p>
""",
    sources=[SRC_REFUND_2015, SRC_WL25, SRC_CHART_2025, SRC_BS_VIKALP, SRC_PIB_2026],
    related=["waitlist-types-gnwl-rlwl-pqwl", "confirmed-seat-with-changes", "rac-ticket-meaning"],
))

G.append(Guide(
    slug="chart-preparation-explained",
    title="Railway Chart Preparation Time (2026): First and Second Chart | Safarnama",
    h1="How chart preparation works",
    description="The first chart is now made by 21:00 the night before for morning trains, and about 8 hours ahead for others. What the chart means for waitlist, RAC and current booking.",
    body="""
<p>The reservation chart is the final passenger list for a train. Once it is prepared, waitlisted tickets either have a berth or they do not, and remaining seats go on sale as "current" booking.</p>

<h2>When the first chart is prepared now</h2>
<p>The Railway Board changed chart timings in July 2025, after a pilot in the Bikaner division:</p>
<ul>
<li><b>Trains leaving between 05:00 and 14:00:</b> first chart by <b>21:00 the previous day</b>.</li>
<li><b>Trains leaving between 14:00 and 05:00:</b> first chart about <b>8 hours before departure</b>.</li>
</ul>
<p>Before this, the first chart was usually prepared about 4 hours before departure. In March 2026 the Ministry described charts as being prepared <b>9 to 18 hours before departure</b>, which matches the 21:00 rule for morning trains. The cancellation windows were moved at the same time (see <a href="/guides/train-ticket-cancellation-refund-rules">refund rules</a>).</p>
<p>The times are counted from the train's departure at its <b>first station</b>. If you board midway, your chart time is earlier than you might think.</p>

<h2>The second chart</h2>
<p>A second chart is prepared between <b>30 and 5 minutes</b> before departure. Seats freed after the first chart, through current booking cancellations, are filled by then.</p>

<h2>What the chart means for you</h2>
<ul>
<li><b>Confirmed:</b> your coach and berth number appear in your PNR status.</li>
<li><b>RAC:</b> you can travel and share a side lower berth; you may get a full berth if someone does not turn up.</li>
<li><b>Waitlisted after the first chart:</b> an e-ticket is cancelled and refunded automatically. See <a href="/guides/waitlist-not-confirmed-what-to-do">what to do next</a>.</li>
</ul>

<h2>Current booking: seats after the chart</h2>
<p>Berths still empty after the first chart are sold as current booking, online and at counters, until the second chart. On busy routes these are rare, but it is worth checking the evening before a morning train.</p>

<h2>Why earlier charts help</h2>
<p>Knowing the night before gives you time to book a connecting journey, take Tatkal on another train or change plans. Safarnama shows journeys with one or more changes where every train still has a seat.</p>
""",
    sources=[SRC_CHART_2025, SRC_PIB_2026, SRC_REFUND_2015],
    related=["waitlist-not-confirmed-what-to-do", "rac-ticket-meaning", "train-ticket-cancellation-refund-rules"],
))

G.append(Guide(
    slug="railway-quotas-explained",
    title="Indian Railway Quotas Explained: GN, TQ, PT, LD, SS and More | Safarnama",
    h1="Railway quotas explained",
    description="What GN, TQ, PT, LD, SS, HP and other quota codes mean on IRCTC, who can book them, and which quota gives you the best chance of a seat.",
    body="""
<p>Every reserved train divides its berths into quotas. Most people book in General, but knowing the others helps you find a seat, and explains why a train can show "waitlist" in one quota and seats in another.</p>

<h2>The quotas you will see most</h2>
<table class="tbl"><thead><tr><th>Code</th><th>Name</th><th>Who it is for</th></tr></thead><tbody>
<tr><td><b>GN</b></td><td>General</td><td>Everyone. Opens 60 days ahead.</td></tr>
<tr><td><b>TQ</b></td><td>Tatkal</td><td>Everyone, booked the day before the journey, at a higher fare. <a href="/guides/tatkal-booking-time-rules">Tatkal guide</a>.</td></tr>
<tr><td><b>PT</b></td><td>Premium Tatkal</td><td>Same timing as Tatkal on selected trains; the fare rises as seats sell.</td></tr>
<tr><td><b>LD</b></td><td>Ladies</td><td>A small number of berths for women travelling alone or with young children.</td></tr>
<tr><td><b>SS</b></td><td>Lower berth / senior citizen</td><td>Lower berths set aside for senior citizens, women aged 45 and over, and pregnant women.</td></tr>
<tr><td><b>HP</b></td><td>Divyangjan (persons with disability)</td><td>For eligible persons with a railway disability concession card, and an escort.</td></tr>
<tr><td><b>DF / DP</b></td><td>Defence / Duty pass</td><td>For defence personnel and railway staff on duty.</td></tr>
<tr><td><b>FT</b></td><td>Foreign tourist</td><td>For foreign passport holders and NRIs, on selected trains.</td></tr>
</tbody></table>
<p class="small muted">Exact eligibility, berth counts and documents vary by train. IRCTC's booking page lists the quotas open for each train and asks for proof where needed.</p>

<h2>Pooled and remote quotas, and why they matter</h2>
<p>Seats are also split by <b>where you board and get off</b>. A long train keeps some berths for passengers starting from intermediate stations (Remote Location quota) and some for short trips inside the route (Pooled quota). This is why the same train can show different availability for different station pairs, and why the type of waitlist you get (GNWL, RLWL, PQWL) changes your chance. See <a href="/guides/waitlist-types-gnwl-rlwl-pqwl">waitlist types</a>.</p>

<h2>Which quota to choose</h2>
<ul>
<li>Start with <b>General</b> as early as you can; the window is 60 days.</li>
<li>If you qualify for <b>Ladies</b> or <b>Lower berth</b>, check those too: they are small but often less crowded.</li>
<li>If General is waitlisted, try <b>Tatkal</b> the day before, or a <b>connecting journey</b> with seats.</li>
</ul>
<p>Safarnama's search lets you pick the quota before searching, so you see seats in the quota you can actually book.</p>
""",
    sources=[SRC_IRCTC, SRC_AIR_ARP, SRC_CC08],
    related=["waitlist-types-gnwl-rlwl-pqwl", "tatkal-booking-time-rules", "advance-booking-60-days"],
))

G.append(Guide(
    slug="waitlist-types-gnwl-rlwl-pqwl",
    title="GNWL, RLWL, PQWL, TQWL: Which Waitlist Confirms? | Safarnama",
    h1="Waitlist types: GNWL, RLWL, PQWL and TQWL",
    description="Your waitlist code tells you which pool of berths you are waiting for. What GNWL, RLWL, PQWL, TQWL and RSWL mean, and which is more likely to confirm.",
    body="""
<p>A waitlisted ticket shows a code before the number, like <b>GNWL 12</b> or <b>PQWL 5</b>. The code tells you which pool of berths you are queuing for. Two tickets with the same number can have very different chances.</p>

<h2>The codes</h2>
<ul>
<li><b>GNWL, General waitlist.</b> For journeys starting at the train's origin or nearby major stations. This is the biggest pool, so it usually moves the most.</li>
<li><b>RLWL, Remote location waitlist.</b> For journeys starting at an important intermediate station that has its own quota. The pool is smaller, so it moves less, although it is cleared on its own priority.</li>
<li><b>PQWL, Pooled quota waitlist.</b> For shorter trips within a long route, for example from the origin to an intermediate station, or between two intermediate stations. Pooled quotas are small, so PQWL often moves slowly.</li>
<li><b>TQWL, Tatkal waitlist.</b> For Tatkal tickets that did not get a berth.</li>
<li><b>RSWL, Roadside station waitlist.</b> For journeys from smaller roadside stations to the end of the route.</li>
<li><b>RAC</b> is not a waitlist: you can travel. See <a href="/guides/rac-ticket-meaning">what RAC means</a>.</li>
</ul>

<h2>How to use this</h2>
<ul>
<li>If your ticket is <b>PQWL or RLWL</b>, try searching from the train's origin or a bigger station; you may get GN quota with seats or a shorter waitlist.</li>
<li>Look at the <b>number and the type together</b>. GNWL 25 can clear on a train with lots of cancellations; PQWL 6 on a festival train may not.</li>
<li>Safarnama shows each class's status and the confirmation chance its data source publishes. If the chance is low, look at the connecting journeys with confirmed seats in the same results.</li>
</ul>

<h2>Limits since 2025</h2>
<p>Since June 2025, the waitlist in each class is capped at 25% of its capacity. Once that is reached the train shows "Regret" and no more waitlisted tickets are sold. If you see Regret, the train is truly full for that quota: switch to another train, a connecting journey or Tatkal.</p>
""",
    sources=[SRC_WL25, SRC_IRCTC, SRC_REFUND_2015],
    related=["waitlist-not-confirmed-what-to-do", "railway-quotas-explained", "rac-ticket-meaning"],
))

G.append(Guide(
    slug="advance-booking-60-days",
    title="How Far in Advance Can You Book Train Tickets? (60-Day Rule) | Safarnama",
    h1="How far ahead you can book: the 60-day rule",
    description="Indian Railways tickets open 60 days ahead (not counting the journey day) since November 2024. Aadhaar is required in the first 15 minutes online. What it means for you.",
    body="""
<p>The advance reservation period is how early tickets go on sale. It was cut from 120 days to <b>60 days</b> from 1 November 2024.</p>

<h2>The rules now</h2>
<ul>
<li>General quota tickets open <b>60 days before the journey</b>, not counting the day of the journey.</li>
<li>Tickets booked before 1 November 2024 under the 120-day rule stayed valid.</li>
<li>Foreign tourists keep their 365-day window, and some daytime trains that already had shorter windows kept them.</li>
</ul>

<h2>Aadhaar in the first 15 minutes (since October 2025)</h2>
<p>From 1 October 2025, during the first 15 minutes after general booking opens for a date, only <b>Aadhaar-verified</b> users can book on the IRCTC website and app. Counter timings did not change, and authorised agents still cannot book in the first 10 minutes of opening day.</p>
<p>If you plan to book the moment a popular date opens (festival trains, for example), verify Aadhaar on your IRCTC account beforehand.</p>

<h2>How to count the 60 days</h2>
<p>Count from the date the train leaves its <b>first station</b>. If the train starts the evening before you board, the window opens a day earlier for you.</p>

<h2>When to book</h2>
<ul>
<li><b>Festivals and holidays</b> (Diwali, Chhath, Holi, summer vacation): book the day the window opens.</li>
<li><b>Ordinary dates on busy routes:</b> 3 to 6 weeks ahead usually has seats in some class.</li>
<li><b>Missed it?</b> Tatkal opens the day before, and connecting journeys can have seats when direct trains are full.</li>
</ul>
""",
    sources=[SRC_AIR_ARP, SRC_AIR_15MIN, SRC_IRCTC],
    related=["tatkal-booking-time-rules", "railway-quotas-explained", "waitlist-not-confirmed-what-to-do"],
))

G.append(Guide(
    slug="boarding-station-change",
    title="Change Boarding Station on IRCTC: Now Up to 30 Minutes Before | Safarnama",
    h1="Changing your boarding station",
    description="Since April 2026 you can change the boarding station of a ticket online up to 30 minutes before departure. How it works and when it beats cancelling.",
    body="""
<p>Sometimes it is easier to catch your train one stop later, or the station you booked from becomes hard to reach. You can change the boarding station on a ticket instead of cancelling it.</p>

<h2>What changed in 2026</h2>
<p>Until 2026, the boarding station could be changed only before the chart was prepared. In March 2026 the Ministry of Railways announced that passengers can change their boarding station <b>digitally up to 30 minutes before departure</b>, and pick the next convenient station without losing their confirmed seat. Class upgrades are also allowed up to 30 minutes before departure.</p>

<h2>How to do it on IRCTC</h2>
<ol class="steps">
<li>Log in and open <b>My Bookings</b> (booked ticket history).</li>
<li>Choose the ticket and select <b>Change Boarding Point</b>.</li>
<li>Pick the new station from the list of stops after your original station, and confirm.</li>
</ol>

<h2>Things to know</h2>
<ul>
<li>The new station must be on the train's route, after the original boarding station.</li>
<li>You give up the original boarding station: you cannot board there after changing.</li>
<li>There is no refund for the part of the route you skip.</li>
<li>Tickets linked as a connecting journey cannot use this feature.</li>
</ul>

<h2>Change or cancel?</h2>
<p>With the 2026 refund rules, cancelling less than 8 hours before departure gives no refund. If you can still reach a later stop, changing the boarding station keeps your seat at no cost.</p>
""",
    sources=[SRC_PIB_2026, SRC_AIR_2026, SRC_SCROLL_CONN],
    related=["train-ticket-cancellation-refund-rules", "chart-preparation-explained", "connecting-journey-two-trains"],
))

G.append(Guide(
    slug="confirmed-seat-with-changes",
    title="Get a Confirmed Train Seat With 1 or 2 Changes | Safarnama",
    h1="Getting a confirmed seat by changing trains",
    description="When every direct train is waitlisted, a journey with 1 or 2 changes where every train has a confirmed seat is often possible. How to find, judge and book one.",
    body="""
<p>On busy routes the direct trains fill up weeks ahead. But trains to and from big junctions have their own seat pools, and two or three of them together can get you there with a confirmed seat all the way. This is what Safarnama was built for.</p>

<h2>Why it works</h2>
<p>Each train has its own quota, and long trains keep separate berths for shorter trips. A train from Delhi to Lucknow and another from Lucknow to Patna can both have seats while every Delhi to Patna train shows waitlist. Changing at a junction turns two available trains into one trip.</p>

<h2>How to find one on Safarnama</h2>
<ol class="steps">
<li>Search your route on the <a href="/">home page</a>.</li>
<li>Open the <b>1 change</b> tab to see two-train journeys, sorted with fully confirmed ones first.</li>
<li>For more options, open Filters and set <b>Max trains</b> to 3 (or more). Safarnama then builds chains of trains where <b>every train has a confirmed seat</b>.</li>
<li>Check the wait at each junction and whether the change is at the same station.</li>
</ol>

<h2>How to judge a journey with changes</h2>
<ul>
<li><b>Waiting time:</b> at least 1 hour between trains; 2 to 4 hours after a long overnight leg.</li>
<li><b>Same station:</b> changing between two stations in a city needs extra time for the road trip.</li>
<li><b>Total time:</b> a few extra hours is usually worth a confirmed berth, especially overnight.</li>
<li><b>Night arrivals:</b> a 03:00 change at a big junction is fine for some travellers, not for others.</li>
</ul>

<h2>How to book it</h2>
<p>Book the first train normally, then book the next one through IRCTC's <b>Connecting Journey Booking</b> with the first PNR, so the tickets are linked. <a href="/guides/connecting-journey-two-trains">Why linking matters</a>.</p>

<h2>Two changes: when it makes sense</h2>
<p>Three trains are for when nothing else works: festival weeks, sudden trips or routes with few trains. Each extra change adds risk from delays, so leave bigger gaps. In return you travel with a seat instead of hoping a waitlist clears.</p>

<p><a class="btn" href="/">Search a route with changes</a></p>
""",
    sources=[SRC_SCROLL_CONN, SRC_IRCTC],
    related=["connecting-journey-two-trains", "waitlist-not-confirmed-what-to-do", "same-train-split-tickets"],
))

G.append(Guide(
    slug="same-train-split-tickets",
    title="Same-Train Split Tickets: Seat on Part of the Route | Safarnama",
    h1="Same-train split tickets",
    description="When a train is full end to end but has seats on parts of the route, two tickets on the same train can cover the whole journey. How it works and what to watch.",
    body="""
<p>Seats on a train are sold by stretches of the route. A berth that someone leaves at a midway station is free for the rest of the way. So a train that shows waitlist from your origin to your destination can still have seats from the origin to a midway station, and from there to the end.</p>

<h2>How a split works</h2>
<ol class="steps">
<li>Ticket 1: from your station to a midway station, where a seat is available.</li>
<li>Ticket 2: from that midway station to your destination, also with a seat.</li>
<li>You stay on the same train. At the midway station you may need to move to a different berth or coach.</li>
</ol>

<h2>Things to watch</h2>
<ul>
<li><b>Moving seats:</b> the berths on the two tickets are usually different. Keep your luggage manageable.</li>
<li><b>Cost:</b> two tickets can cost a little more than one, because each has its own minimum charges.</li>
<li><b>If the train runs late,</b> both tickets are on the same train, so there is no missed connection.</li>
<li><b>Check both tickets are confirmed</b> before relying on the plan.</li>
</ul>

<h2>Finding splits</h2>
<p>Safarnama's search checks splits automatically and shows them as ticket tricks in the results. The <b>Seat-hop finder</b> tab does the same for one train you already have in mind.</p>
""",
    sources=[SRC_IRCTC, SRC_REFUND_2015],
    related=["confirmed-seat-with-changes", "railway-quotas-explained", "connecting-journey-two-trains"],
))

G.append(Guide(
    slug="train-late-refund-tdr",
    title="Train Late by 3+ Hours: Refund Rules and TDR | Safarnama",
    h1="Train late by more than 3 hours: getting your refund",
    description="If your train is more than 3 hours late and you don't travel, you get a full refund if you act before it leaves. TDR rules, missed connections and the 2026 changes.",
    body="""
<p>If your train is badly delayed, you do not have to take it. The refund rules give you your money back in full, but only if you act at the right time.</p>

<h2>The 3-hour rule</h2>
<p>If the train is <b>more than 3 hours late at your boarding station</b> and you decide not to travel, you get a <b>full refund with no cancellation charge</b>. For e-tickets, this had to be requested online (by cancelling or filing a TDR) <b>before the train actually departs</b> from your station. After it leaves, no refund is given.</p>

<h2>What changed in 2026</h2>
<p>In March 2026 the Ministry of Railways said refunds are now processed automatically on cancellation and the TDR requirement for e-tickets was removed. In practice: open your booking on IRCTC as soon as you see the delay, and cancel before the train leaves.</p>

<h2>Missed connection because the first train was late</h2>
<p>If you booked two trains as a <b>connecting journey</b> (linked PNRs) and miss the second because the first ran late, the refund rules allow a refund for the second ticket. The 2015 rules required a TDR within 3 hours of the first train's actual arrival. Separate, unlinked tickets do not get this protection. <a href="/guides/connecting-journey-two-trains">How to link tickets</a>.</p>

<h2>Train cancelled</h2>
<p>If the railway cancels the train, e-tickets are refunded in full automatically.</p>

<h2>Tips</h2>
<ul>
<li>Check the train's running status on Safarnama's Track train tool before leaving for the station.</li>
<li>Cancel before departure if you will not travel: waiting until after it leaves loses the refund.</li>
<li>Keep 2 hours or more between trains on long journeys, so a delay does not cost you the second train.</li>
</ul>
""",
    sources=[SRC_REFUND_2015, SRC_PIB_2026],
    related=["train-ticket-cancellation-refund-rules", "connecting-journey-two-trains", "chart-preparation-explained"],
))

G.append(Guide(
    slug="rac-ticket-meaning",
    title="What Is RAC in Train Tickets? Can You Travel? | Safarnama",
    h1="What RAC means and whether you can travel",
    description="RAC (Reservation Against Cancellation) lets you board and share a side lower berth. How RAC becomes confirmed, what happens at charting, and cancellation charges.",
    body="""
<p><b>RAC</b> stands for Reservation Against Cancellation. It sits between a confirmed ticket and the waitlist: you can travel, but you start with half a berth.</p>

<h2>What you get with RAC</h2>
<ul>
<li>You can <b>board the train</b> in your reserved class.</li>
<li>Two RAC passengers <b>share one side lower berth</b>, which works as a seat for two by day.</li>
<li>If a confirmed passenger cancels or does not turn up, the ticket checker can give you a full berth.</li>
</ul>

<h2>How RAC changes before the journey</h2>
<p>As confirmed passengers cancel, RAC tickets move up to confirmed berths, and waitlisted tickets move up to RAC. Check your PNR status after the first chart, which is now prepared by 21:00 the night before for morning trains and about 8 hours ahead for others. <a href="/guides/chart-preparation-explained">Chart timings</a>.</p>

<h2>Cancelling an RAC ticket</h2>
<p>Under the 2015 refund rules, cancelling an RAC ticket costs a clerkage charge of ₹60 per passenger (plus GST in AC classes) if done in time before departure. IRCTC shows the exact refund before you confirm. See the full <a href="/guides/train-ticket-cancellation-refund-rules">refund rules</a>.</p>

<h2>Should you book RAC?</h2>
<p>For a day trip or a short overnight, RAC is usually fine. For a long overnight journey, look for a fully confirmed option first: Safarnama shows connecting journeys where every train has a confirmed berth next to the RAC direct trains.</p>
""",
    sources=[SRC_REFUND_2015, SRC_CHART_2025, SRC_IRCTC],
    related=["waitlist-types-gnwl-rlwl-pqwl", "waitlist-not-confirmed-what-to-do", "chart-preparation-explained"],
))

GUIDES: Dict[str, Guide] = {g.slug: g for g in G}
