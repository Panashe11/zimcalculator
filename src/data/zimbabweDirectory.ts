
export type SupportCategory =
  | 'Emergency'
  | 'Shelter'
  | 'Legal'
  | 'Medical'
  | 'Counselling'
  | 'Child Protection'
  | 'Community Support';

export interface SupportOrg {
  id: string;
  name: string;
  category: SupportCategory;
  services: string;

  // Main number displayed by the ResourceFinder.
  phone: string;

  // True only where a toll-free number is listed.
  // Check network restrictions in phoneNote.
  tollFree: boolean;

  // Other contact methods and alternative numbers.
  channels: string[];

  locations: string;
  hours: string;

  // Important information about calling the number.
  phoneNote?: string;

  // Official or supporting source for checking the listing.
  sourceUrl: string;
}

export const ZIMBABWE_DIRECTORY: SupportOrg[] = [
  {
    id: 'musasa-project',
    name: 'Musasa Project',
    category: 'Shelter',
    services:
      'Support for survivors of gender-based violence, including psychosocial support and referrals. Contact Musasa to confirm available shelter and emergency assistance.',
    phone: '08080074',
    tollFree: true,
    channels: [
      'Econet: 08080074',
      'NetOne: 08010074',
      'Telecel: 0731080074',
      'Office: +263 242 706284',
      'Walk-in: 64 Selous Avenue, Harare',
    ],
    locations: 'Harare, Bulawayo, Gweru, Mutare and Masvingo',
    hours: 'Confirm helpline and office availability directly.',
    phoneNote:
      'The toll-free number depends on the mobile network. Use the alternative number for your network.',
    sourceUrl: 'https://musasa.co.zw/',
  },

  {
    id: 'zrp-vfu',
    name: 'Zimbabwe Republic Police (ZRP)',
    category: 'Emergency',
    services:
      'Emergency police assistance. Survivors can ask for the Victim Friendly Unit at a police station for assistance with cases involving violence or abuse.',
    phone: '995',
    tollFree: false,
    channels: [
      'Police emergency: 995',
      'Alternative emergency: 112 (Econet)',
      'Alternative emergency: 114 (NetOne)',
      'Visit your nearest police station and ask for the Victim Friendly Unit.',
    ],
    locations: 'Police stations across Zimbabwe',
    hours: 'Emergency assistance: 24/7',
    phoneNote:
      'Emergency numbers and availability may vary by network. If a call does not connect, seek help at the nearest police station.',
    sourceUrl: 'https://www.gov.uk/foreign-travel-advice/zimbabwe/getting-help',
  },

  {
    id: 'childline-zim',
    name: 'Childline Zimbabwe',
    category: 'Child Protection',
    services:
      'Free and confidential counselling, psychosocial support and child protection assistance for children and young people.',
    phone: '116',
    tollFree: true,
    channels: [
      'Free helpline: 116',
      'WhatsApp: +263 719 116 116',
      'WhatsApp: +263 732 116 116',
      'Drop-in centres across Zimbabwe',
      'Email: 116@childline.org.zw',
    ],
    locations: 'Drop-in centres across all 10 provinces of Zimbabwe',
    hours: 'Helpline: 24/7. Drop-in centres: Monday-Friday, 08:30-16:30.',
    phoneNote:
      'The 116 helpline is free from Zimbabwean mobile networks and TelOne landlines.',
    sourceUrl: 'https://www.childline.org.zw/contact-us',
  },

  {
    id: 'adult-rape-clinic',
    name: 'Adult Rape Clinic',
    category: 'Medical',
    services:
      'Medical care and support for survivors of rape and sexual assault, including clinical assessment, counselling and referrals.',
    phone: '08080472',
    tollFree: true,
    channels: [
      '24-hour toll-free line: 08080472',
      'WhatsApp: +263 775 672 770',
      'Harare: Ward C9, Parirenyatwa Hospital',
    ],
    locations:
      'Harare, Kadoma, Gokwe, Masvingo and Mutare',
    hours:
      'The helpline is listed as 24-hour. Confirm clinic attendance arrangements before travelling.',
    phoneNote:
      'For urgent medical attention, go to the nearest hospital emergency department.',
    sourceUrl: 'https://adultrapeclinic.org/seek-help/',
  },

  {
    id: 'zwla',
    name: 'Zimbabwe Women Lawyers Association (ZWLA)',
    category: 'Legal',
    services:
      'Legal aid and advice concerning women’s and children’s rights, including assistance with legal matters and referrals.',
    phone: '08080131',
    tollFree: true,
    channels: [
      'Toll-free legal assistance: 08080131',
      'Harare office: 0242 708491',
      'Harare office: 0242 706820',
      'Bulawayo office: 09 887186 / 09 887187',
      'Email: zwla@zwla.co.zw',
    ],
    locations: 'Harare and Bulawayo offices, with other service locations.',
    hours: 'Contact the relevant office to confirm opening hours.',
    phoneNote:
      'The official website lists this as a toll-free legal assistance number.',
    sourceUrl: 'https://www.zwla.co.zw/contact-us',
  },

  {
    id: 'padare',
    name: 'Padare / Enkundleni / Men’s Forum on Gender',
    category: 'Community Support',
    services:
      'Community gender dialogues, gender awareness and initiatives that encourage men to participate in promoting gender equality.',
    phone: '+263 4 750 495',
    tollFree: false,
    channels: [
      'Voice call: +263 4 750 495',
      'Office: No. 10 Cardigan Road, Belvedere, Harare',
    ],
    locations: 'Harare, Zimbabwe',
    hours: 'Confirm operating hours directly.',
    phoneNote:
      'Contact the organisation to confirm the specific support services currently available.',
    sourceUrl: 'https://padare.org.zw/',
  },
];
