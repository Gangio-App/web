import { LegalLayout } from "./legal/LegalLayout";

const LAST_UPDATED = "December 9, 2026";

export function PaidServices() {
  return (
    <LegalLayout
      current="/paid-services"
      title="Gang Coins & Shop Terms"
      tagline="How Gang Coins, the Gang Shop, gifts and Server Boosts work."
      updated={LAST_UPDATED}
      summary="Gang Coins are a free in-app reward with no cash value. Spending them on shop items, gifts or Server Boosts gives you a licence to use that item on Gangio, not ownership. Spends are delivered immediately and can't be undone, except where these terms say so (like unclaimed gifts). Abuse, farming or exploits can lead to coins and items being removed."
    >
      <p>
        These Gang Coins &amp; Shop Terms (&quot;Shop Terms&quot;) apply when you earn, hold or
        spend Gang Coins, buy items in the Gang Shop, send or receive gifts, or boost a server.
        They are part of our <a href="/terms">Terms of Service</a> and{" "}
        <a href="/acceptable-use">Acceptable Use Policy</a>. If anything here conflicts with the
        Terms of Service, these Shop Terms win for the Gang Shop.
      </p>

      <h2>1. Who can use the shop</h2>
      <p>
        You must be at least 13 years old (or older, if your country requires it) and have a
        Gangio account in good standing. If you're under the age of majority where you live, you
        should use the shop with the permission of a parent or guardian.
      </p>

      <h2>2. What Gang Coins are</h2>
      <ul>
        <li>
          <strong>A reward, not money.</strong> Gang Coins are earned by using Gangio (daily
          check-ins, chatting, voice time, invites and one-time challenges). They are not
          currency, have no cash or real-world value and are not your property.
        </li>
        <li>
          <strong>No cashing out.</strong> Gang Coins can't be sold, exchanged for money or
          anything outside Gangio, or traded with other people, except by the gift feature
          described below.
        </li>
        <li>
          <strong>Earning limits.</strong> Daily limits and other rules decide how many coins
          you can earn. We may change how coins are earned, the amounts and the limits at any
          time.
        </li>
        <li>
          <strong>Mistakes.</strong> If coins or items reach your account through a bug or
          mistake, we may remove them.
        </li>
      </ul>

      <h2>3. Buying items</h2>
      <ul>
        <li>
          <strong>A licence, not ownership.</strong> When you spend coins on an item (like an
          avatar frame or name style), you get a personal, limited, non-transferable,
          revocable licence to use it on Gangio. You don't own the item or the art.
        </li>
        <li>
          <strong>Immediate delivery.</strong> Items are delivered to your account as soon as
          you confirm the checkout. Because delivery is immediate, purchases can't be
          cancelled or refunded, except where these terms or the law say otherwise.
        </li>
        <li>
          <strong>Prices and availability.</strong> Prices are shown in Gang Coins before you
          confirm. We may add, change, rename, re-price or retire items at any time. If an item
          you own is retired, we'll try to keep it working on your account, but can't promise
          it will be available forever.
        </li>
      </ul>

      <h2>4. Gifts</h2>
      <ul>
        <li>You can gift coins or shop items to a friend. The coins leave your wallet when you send the gift.</li>
        <li>
          If a gift isn't claimed within 14 days, it expires and the coins go back to the
          sender. Once a gift is claimed, it can't be returned.
        </li>
        <li>You can't gift an item to someone who already owns it.</li>
        <li>
          Using gifts to move coins between your own accounts, to sell coins or items, or to
          pay for anything outside Gangio is not allowed.
        </li>
      </ul>

      <h2>5. Server Boosts</h2>
      <p>
        Coins you put into a server's boost pool are used up to keep that server boosted. Each
        boost lasts 30 days. Contributions can't be moved to another server or returned,
        including if the server is deleted, you leave it or you're removed from it. Boost
        perks depend on the server's level and may change over time.
      </p>

      <h2>6. Challenges and rewards</h2>
      <p>
        From time to time we run challenges (for example, &quot;Buy your first shop
        item&quot;) that pay a Gang Coin bonus. Each challenge pays once per person. We decide
        when a challenge is complete, and we may change or end challenges at any time.
      </p>

      <h2>7. Fair play</h2>
      <p>
        Farming coins with bots, scripts, spam, multiple accounts or exploits breaks these
        terms and our <a href="/acceptable-use">Acceptable Use Policy</a>. If we find abuse, we
        may remove coins and items, reset wallets or suspend accounts.
      </p>

      <h2>8. If your account ends</h2>
      <p>
        If you delete your account, or it's terminated for breaking our rules, your Gang Coins,
        items and gifts are lost. They aren't refunded or moved to another account.
      </p>

      <h2>9. Changes to these terms</h2>
      <p>
        We may update these Shop Terms. When the changes are significant, we'll let you know in
        the app. Using the shop after an update means you accept the new terms.
      </p>

      <h2>10. Contact</h2>
      <p>
        Questions about the shop or a missing item? <a href="/contact">Contact us</a> and we'll
        help.
      </p>
    </LegalLayout>
  );
}
