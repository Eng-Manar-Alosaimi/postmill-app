/**
 * Draft legal text for the public /privacy and /terms pages. The operator is
 * expected to review and edit it (ideally with legal advice) before launch.
 */

export type LegalDoc = 'privacy' | 'terms';

interface LegalSection {
  heading: string;
  body: string[];
}

interface LegalText {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

export const LEGAL_CONTENT: Record<'ar' | 'en', Record<LegalDoc, LegalText>> = {
  ar: {
    privacy: {
      title: 'سياسة الخصوصية',
      updated: 'آخر تحديث: 8 ديسمبر 2026',
      intro:
        'توضح هذه السياسة البيانات التي نجمعها عند استخدامك للمنصة، وكيف نستخدمها ونحميها، والخيارات المتاحة لك. المنصة أداة لجدولة المحتوى ونشره على حسابات التواصل الاجتماعي وتحرير الوسائط قبل نشرها.',
      sections: [
        {
          heading: 'البيانات التي نجمعها',
          body: [
            'بيانات الحساب: الاسم والبريد الإلكتروني وكلمة المرور (مخزنة بشكل مشفّر غير قابل للاسترجاع) وإعدادات اللغة والمنطقة الزمنية.',
            'الحسابات المرتبطة: عند ربط حساب على منصة تواصل (مثل يوتيوب وتيك توك وإنستغرام) نحصل من تلك المنصة على اسم الحساب وصورته ومعرّفه ورموز الوصول اللازمة للنشر نيابةً عنك، وذلك فقط بالصلاحيات التي توافق عليها.',
            'المحتوى: النصوص والصور ومقاطع الفيديو التي ترفعها أو تنشئها أو تجدولها داخل المنصة.',
            'الإحصائيات: أرقام أداء منشوراتك وحساباتك (مثل المشاهدات والإعجابات والتعليقات) كما توفرها المنصات المرتبطة.',
            'بيانات الاستخدام التقنية: مثل نوع المتصفح وسجلات الأخطاء اللازمة لتشغيل الخدمة وتأمينها.',
          ],
        },
        {
          heading: 'كيف نستخدم البيانات',
          body: [
            'نستخدم البيانات لتشغيل الخدمة فقط: نشر المحتوى في الوقت الذي تحدده، وعرض الإحصائيات، وتحرير الوسائط، وإدارة فريق العمل.',
            'لا نبيع بياناتك، ولا نستخدم البيانات التي نحصل عليها من منصات التواصل لأي غرض غير تقديم الخدمة لك، ولا نستخدمها للإعلانات.',
            'استخدام بيانات Google وYouTube يلتزم بسياسة بيانات مستخدمي خدمات Google API، بما في ذلك متطلبات الاستخدام المحدود.',
          ],
        },
        {
          heading: 'منصات التواصل والخدمات الخارجية',
          body: [
            'عند استخدام ميزات يوتيوب فإنك توافق على شروط خدمة YouTube (https://www.youtube.com/t/terms)، وتنطبق عليك سياسة خصوصية Google (https://policies.google.com/privacy).',
            'تخضع حساباتك على تيك توك وإنستغرام وفيسبوك وغيرها لشروط تلك المنصات وسياسات خصوصيتها.',
            'ميزات الذكاء الاصطناعي تعمل بمفاتيح مزوّد تضيفها أنت، ويُرسل المحتوى المطلوب معالجته إلى ذلك المزوّد فقط عند استخدامك للميزة.',
          ],
        },
        {
          heading: 'الحماية',
          body: [
            'نشفّر رموز الوصول والمفاتيح السرية عند تخزينها، ونقصر الوصول إلى بيانات كل مساحة عمل على أعضائها.',
          ],
        },
        {
          heading: 'الاحتفاظ بالبيانات وحذفها',
          body: [
            'يمكنك فصل أي حساب مرتبط في أي وقت من صفحة القنوات، فنتوقف عن استخدام رموز الوصول الخاصة به.',
            'يمكنك أيضًا إلغاء صلاحية المنصة من إعدادات حسابك في منصة التواصل نفسها (مثل صفحة أذونات حساب Google: https://myaccount.google.com/permissions).',
            'عند طلب حذف حسابك نحذف بياناتك الشخصية والمحتوى المرتبط بها خلال مدة معقولة، باستثناء ما يلزمنا الاحتفاظ به قانونيًا.',
          ],
        },
        {
          heading: 'ملفات تعريف الارتباط',
          body: [
            'نستخدم ملفات تعريف الارتباط الضرورية لتسجيل الدخول وحماية الطلبات وحفظ تفضيلات اللغة.',
          ],
        },
        {
          heading: 'الأطفال',
          body: ['المنصة غير موجهة لمن هم دون 13 عامًا، ولا نجمع بياناتهم عن قصد.'],
        },
        {
          heading: 'التغييرات والتواصل',
          body: [
            'قد نحدّث هذه السياسة، وسننشر النسخة المحدثة في هذه الصفحة مع تاريخ التحديث.',
            'لأي سؤال أو طلب يخص بياناتك، تواصل معنا من خلال الدعم داخل المنصة.',
          ],
        },
      ],
    },
    terms: {
      title: 'شروط الخدمة',
      updated: 'آخر تحديث: 8 ديسمبر 2026',
      intro:
        'باستخدامك للمنصة فإنك توافق على هذه الشروط. إذا لم توافق عليها فيرجى عدم استخدام الخدمة.',
      sections: [
        {
          heading: 'الخدمة',
          body: [
            'المنصة تتيح لك جدولة المحتوى ونشره على حساباتك في منصات التواصل، وتحرير الصور والفيديو، ومتابعة الإحصائيات، والعمل ضمن فريق.',
          ],
        },
        {
          heading: 'حسابك',
          body: [
            'أنت مسؤول عن صحة بيانات حسابك وعن الحفاظ على سرية كلمة المرور، وعن كل نشاط يتم من خلال حسابك.',
          ],
        },
        {
          heading: 'المحتوى الخاص بك',
          body: [
            'يبقى المحتوى ملكًا لك. تمنحنا الإذن بمعالجته وتخزينه ونشره على الحسابات التي تختارها فقط بالقدر اللازم لتقديم الخدمة.',
            'أنت مسؤول عن أن يكون المحتوى الذي تنشره قانونيًا وأن لديك حق نشره.',
          ],
        },
        {
          heading: 'منصات التواصل',
          body: [
            'عند ربط حساب على منصة تواصل فإنك تلتزم بشروط تلك المنصة. استخدام ميزات يوتيوب يعني موافقتك على شروط خدمة YouTube (https://www.youtube.com/t/terms).',
            'قد تغيّر منصات التواصل واجهاتها أو قيودها في أي وقت، وقد يؤثر ذلك على بعض الميزات دون أن يكون ذلك بتقصير منا.',
          ],
        },
        {
          heading: 'الاستخدام المقبول',
          body: [
            'يُمنع استخدام المنصة لإرسال الرسائل المزعجة، أو نشر محتوى مخالف للقانون أو مسيء أو مضلل، أو التحايل على قيود منصات التواصل، أو محاولة اختراق الخدمة أو تعطيلها.',
          ],
        },
        {
          heading: 'ميزات الذكاء الاصطناعي',
          body: [
            'نتائج الذكاء الاصطناعي قد تحتوي أخطاء، وعليك مراجعتها قبل نشرها.',
          ],
        },
        {
          heading: 'إيقاف الخدمة',
          body: [
            'يمكنك التوقف عن استخدام الخدمة وحذف حسابك في أي وقت. ويحق لنا إيقاف الحسابات التي تخالف هذه الشروط.',
          ],
        },
        {
          heading: 'إخلاء المسؤولية',
          body: [
            'تُقدَّم الخدمة كما هي، ولا نضمن خلوها من الانقطاع أو الأخطاء. وفي حدود ما يسمح به القانون، لا نتحمل مسؤولية الأضرار غير المباشرة الناتجة عن استخدامها.',
          ],
        },
        {
          heading: 'التغييرات والتواصل',
          body: [
            'قد نحدّث هذه الشروط، وسننشر النسخة المحدثة في هذه الصفحة. استمرارك في الاستخدام بعد التحديث يعني موافقتك عليه.',
            'لأي سؤال، تواصل معنا من خلال الدعم داخل المنصة.',
          ],
        },
      ],
    },
  },
  en: {
    privacy: {
      title: 'Privacy Policy',
      updated: 'Last updated: December 8, 2026',
      intro:
        'This policy explains what data we collect when you use the platform, how we use and protect it, and the choices you have. The platform is a tool to schedule and publish content to social media accounts and to edit media before posting.',
      sections: [
        {
          heading: 'Data we collect',
          body: [
            'Account data: name, email, password (stored as a one-way hash), language and time zone settings.',
            'Connected accounts: when you connect a social account (such as YouTube, TikTok or Instagram), we receive its name, picture, id and the access tokens needed to post on your behalf, limited to the permissions you approve.',
            'Content: the text, images and videos you upload, create or schedule in the platform.',
            'Analytics: performance numbers for your posts and accounts (such as views, likes and comments) as provided by the connected platforms.',
            'Technical usage data: such as browser type and error logs needed to run and secure the service.',
          ],
        },
        {
          heading: 'How we use data',
          body: [
            'We use data only to run the service: publishing content at the time you choose, showing analytics, editing media and managing your team.',
            'We do not sell your data, we do not use data received from social platforms for anything other than providing the service to you, and we do not use it for advertising.',
            "Our use of information received from Google APIs, including YouTube, adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
          ],
        },
        {
          heading: 'Social platforms and third parties',
          body: [
            'By using YouTube features you agree to the YouTube Terms of Service (https://www.youtube.com/t/terms), and the Google Privacy Policy (https://policies.google.com/privacy) applies.',
            'Your TikTok, Instagram, Facebook and other accounts remain subject to those platforms’ terms and privacy policies.',
            'AI features run on provider keys you add yourself; content you ask to process is sent to that provider only when you use the feature.',
          ],
        },
        {
          heading: 'Security',
          body: [
            'Access tokens and secret keys are encrypted at rest, and each workspace’s data is limited to its members.',
          ],
        },
        {
          heading: 'Retention and deletion',
          body: [
            'You can disconnect any connected account at any time from the channels page, and we stop using its access tokens.',
            'You can also revoke the platform’s access from the social platform itself (for Google: https://myaccount.google.com/permissions).',
            'When you ask us to delete your account, we delete your personal data and related content within a reasonable time, except what we must keep by law.',
          ],
        },
        {
          heading: 'Cookies',
          body: ['We use essential cookies for sign-in, request protection and language preferences.'],
        },
        {
          heading: 'Children',
          body: ['The platform is not directed to children under 13, and we do not knowingly collect their data.'],
        },
        {
          heading: 'Changes and contact',
          body: [
            'We may update this policy and will publish the new version on this page with its date.',
            'For any question or request about your data, contact us through support in the platform.',
          ],
        },
      ],
    },
    terms: {
      title: 'Terms of Service',
      updated: 'Last updated: December 8, 2026',
      intro: 'By using the platform you agree to these terms. If you do not agree, please do not use the service.',
      sections: [
        {
          heading: 'The service',
          body: [
            'The platform lets you schedule and publish content to your social media accounts, edit images and video, follow analytics and work as a team.',
          ],
        },
        {
          heading: 'Your account',
          body: [
            'You are responsible for accurate account details, for keeping your password secret, and for all activity under your account.',
          ],
        },
        {
          heading: 'Your content',
          body: [
            'Your content stays yours. You allow us to process, store and publish it to the accounts you choose, only as needed to provide the service.',
            'You are responsible for making sure the content you publish is lawful and that you have the right to publish it.',
          ],
        },
        {
          heading: 'Social platforms',
          body: [
            'When you connect a social account you must follow that platform’s terms. Using YouTube features means you agree to the YouTube Terms of Service (https://www.youtube.com/t/terms).',
            'Social platforms may change their APIs or limits at any time, which can affect some features without fault on our side.',
          ],
        },
        {
          heading: 'Acceptable use',
          body: [
            'Do not use the platform for spam, unlawful, abusive or misleading content, to get around social platforms’ limits, or to attack or disrupt the service.',
          ],
        },
        {
          heading: 'AI features',
          body: ['AI output may contain mistakes; review it before you publish.'],
        },
        {
          heading: 'Ending the service',
          body: [
            'You can stop using the service and delete your account at any time. We may suspend accounts that break these terms.',
          ],
        },
        {
          heading: 'Disclaimer',
          body: [
            'The service is provided as is, without a guarantee of uninterrupted or error-free operation. To the extent the law allows, we are not liable for indirect damages arising from its use.',
          ],
        },
        {
          heading: 'Changes and contact',
          body: [
            'We may update these terms and will publish the new version on this page. Continuing to use the service after an update means you accept it.',
            'For any question, contact us through support in the platform.',
          ],
        },
      ],
    },
  },
};
