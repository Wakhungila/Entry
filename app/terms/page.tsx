import DownloadPdfButton from "@/components/download-pdf-button";

export default function TermsPage() {
  return (
    <main className="container" style={{ padding: "2rem 1rem", maxWidth: 820 }}>
      <div className="legal-doc" style={{ background: "#fff", color: "#111", padding: "2rem", borderRadius: 12, boxShadow: "0 2px 12px rgba(0,0,0,0.08)" }}>
      <h1>Terms &amp; conditions</h1>
      <p><strong>Effective Date:</strong> December 17, 2026</p>
      <p><strong>Last Updated:</strong> December 17, 2026</p>
      <p>Welcome to Entry (the &quot;Platform,&quot; &quot;Service,&quot; or &quot;App&quot;), operated by Entry, a company incorporated under the laws of Kenya, with its principal place of business at Nairobi, Kenya (&quot;Company,&quot; &quot;we,&quot; &quot;us,&quot; or &quot;our&quot;).</p>
      <p>By accessing, downloading, installing, or using our website, mobile application, or any associated services, you agree to be bound by these Terms &amp; Conditions (&quot;Terms&quot;). If you do not agree with any part of these Terms, you must immediately cease using the Service.</p>

      <h2>1. Eligibility &amp; Account Registration</h2>
      <p>1.1. Age Requirement: You must be at least 18 years old (or the age of majority in your jurisdiction) to create an account and use the Service. By using the Service, you represent and warrant that you meet this requirement.</p>
      <p>1.2. Account Information: When registering an account, you agree to provide accurate, current, and complete information. You are responsible for maintaining the confidentiality of your login credentials and for all activities that occur under your account.</p>
      <p>1.3. Unauthorized Access: You agree to notify us immediately at support@entry.app of any unauthorized use of your account or any other breach of security. We are not liable for any loss or damage arising from your failure to safeguard your account credentials.</p>

      <h2>2. License to Use the Service</h2>
      <p>Subject to your compliance with these Terms, we grant you a limited, non-exclusive, non-transferable, non-sublicensable, and revocable license to access and use the Service solely for your personal or internal business purposes. You may not copy, modify, distribute, sell, or lease any part of our Service or included software. You may not reverse engineer or attempt to extract the source code of our software, unless laws prohibit those restrictions. You may not use the Service for any illegal, fraudulent, or unauthorized purpose.</p>

      <h2>3. User Content &amp; Acceptable Use</h2>
      <p>3.1. Ownership: You retain all ownership rights in any text, images, files, or other materials you upload, submit, or transmit through the Service (&quot;User Content&quot;).</p>
      <p>3.2. License to Us: By submitting User Content, you grant Entry a worldwide, royalty-free, non-exclusive license to host, store, reproduce, modify, and display your User Content solely as necessary to operate, improve, and provide the Service to you.</p>
      <p>3.3. Prohibited Conduct: You agree not to upload, post, or transmit User Content or engage in conduct that violates any applicable law; infringes upon the intellectual property, privacy, or other rights of any third party; contains viruses, malware, trojan horses, or other malicious code; harasses, abuses, threatens, or defames any individual or group; or interferes with or disrupts the integrity, performance, or security of the Service. We reserve the right (but have no obligation) to remove any User Content and suspend accounts that violate these Terms.</p>

      <h2>4. Subscriptions, Billing, &amp; Refunds</h2>
      <p>4.1. Fees: Certain features of the Service may require a paid subscription (&quot;Paid Plan&quot;). All fees are stated in KES and are exclusive of applicable taxes unless otherwise stated.</p>
      <p>4.2. Auto-Renewal: Paid Plans automatically renew at the end of each billing cycle (monthly or annually) unless canceled at least 24 hours before the renewal date through your account settings or app store subscription manager.</p>
      <p>4.3. Refund Policy: Except where required by applicable law, all payments are non-refundable and there are no refunds or credits for partially used billing periods. Event ticket refunds follow each event&apos;s policy and our 24-hour rule before event start.</p>
      <p>4.4. Price Changes: We reserve the right to modify subscription fees upon at least 30 days&apos; prior notice. Continued use of the Service after the price change takes effect constitutes your agreement to the new price.</p>

      <h2>5. Intellectual Property Rights</h2>
      <p>All rights, title, and interest in and to the Service—including software, code, algorithms, UI/UX design, graphics, logos, trademarks, and content (excluding User Content)—are and will remain the exclusive property of Entry and its licensors. Nothing in these Terms grants you the right to use our trademarks, logos, or brand features without our prior written consent.</p>

      <h2>6. Third-Party Services &amp; Links</h2>
      <p>The Service may integrate with or contain links to third-party websites, payment processors, or services that are not owned or controlled by us. We assume no responsibility for the content, privacy policies, or practices of any third-party services. Your use of third-party services is at your own risk and governed by their respective terms.</p>

      <h2>7. Termination &amp; Suspension</h2>
      <p>7.1. By You: You may terminate your account at any time by following the account deletion instructions in the App settings or by contacting support@entry.app.</p>
      <p>7.2. By Us: We may suspend or terminate your access to the Service immediately, without prior notice or liability, if you breach these Terms, fail to pay applicable fees, or if we are required to do so by law.</p>
      <p>7.3. Effect of Termination: Upon termination, your right to use the Service will cease immediately. Certain provisions—including Intellectual Property, Disclaimers, Limitation of Liability, and Indemnification—shall survive termination.</p>

      <h2>8. Disclaimers &amp; Limitation of Liability</h2>
      <p>8.1. &quot;AS IS&quot; Disclaimer: The Service is provided on an &quot;AS IS&quot; and &quot;AS AVAILABLE&quot; basis without warranties of any kind, whether express or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, or non-infringement.</p>
      <p>8.2. Limitation of Liability: To the maximum extent permitted by applicable law, in no event shall Entry, its directors, employees, or affiliates be liable for any indirect, incidental, special, consequential, or punitive damages—including loss of profits, data, or goodwill—arising out of your use or inability to use the Service. Our total cumulative liability for any claim arising out of these Terms shall not exceed the greater of $100 USD or the total amount you paid us in the twelve (12) months preceding the claim.</p>

      <h2>9. Indemnification</h2>
      <p>You agree to defend, indemnify, and hold harmless Entry and its officers, directors, employees, and agents from and against any claims, damages, obligations, losses, liabilities, costs, or debt arising from: (a) your use of the Service; (b) your violation of these Terms; or (c) your violation of any third-party right, including intellectual property or privacy rights.</p>

      <h2>10. Governing Law &amp; Dispute Resolution</h2>
      <p>These Terms shall be governed by and construed in accordance with the laws of Kenya, without regard to its conflict of law provisions. Any dispute arising out of or relating to these Terms shall first be attempted to be resolved informally by contacting legal@entry.app. If unresolved within 30 days, the dispute shall be submitted to the exclusive jurisdiction of the courts located in Nairobi, Kenya.</p>

      <h2>11. Changes to These Terms</h2>
      <p>We may update these Terms from time to time. When we make material changes, we will notify you by updating the &quot;Last Updated&quot; date at the top of this page and, where appropriate, sending an in-app notification or email. Your continued use of the Service after any changes become effective constitutes acceptance of the revised Terms.</p>

      <h2>12. Contact Information</h2>
      <p>If you have any questions about these Terms &amp; Conditions, please contact us:</p>
      <p>Email: legal@entry.app</p>
      <p>Address: Entry, Nairobi, Kenya      </p>
      <DownloadPdfButton />
      </div>
    </main>
  );
}
