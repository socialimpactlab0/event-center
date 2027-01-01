// 這個檔案放「設定」。要加圖、換字、換網址，改這裡就好，index.html 不用動。

// LINE 給你的 LIFF ID，長得像 1234567890-AbcdEfgh。還沒有就先空著。
const LIFF_ID = "";

// 每一對大括號 { } 是一張圖。要加一張，就複製一整段貼在下面，再改內容。
const CARDS = [
  {
    id: "0109",            // 代號，每張都要不一樣
    name: "1/9 幸福茶會",   // 名稱，只有你看得到

    // 圖片。JPG 或 PNG，長和寬都不要超過 1024。
    // 換圖的時候請用新的檔名。舊圖的檔案不要刪，之前傳出去的訊息還在用它。
    image: "images/0109.jpg",

    // 點圖片，會打開這個網址
    link: "https://socialimpactlab0.github.io/0109-happiness/?utm_source=line&utm_medium=share&utm_campaign=0109_tea&utm_content=line_card",

    // 朋友的手機跳通知時，看到的字
    notice: "1/9（六）周明輝院長公益講座：這次，換我預約您一個下午，好嗎？",

    // 圖上可以點的字，每個字可以開不同的網址。
    // color 是底色：red 紅、green 綠、yellow 黃、white 白。
    // color 寫 none 是透明的，用在「圖上本來就有字」的時候，只要蓋在那個字上面就能點。
    // left、top 是離左邊、離上面多遠；width、height 是寬和高。都是百分比，整張圖是 100。
    words: [
      {
        text: "我要報名",
        color: "red",
        link: "https://socialimpactlab0.github.io/0109-happiness/?utm_source=line&utm_medium=share&utm_campaign=0109_tea&utm_content=line_card#registration",
        left: 5, top: 72, width: 34, height: 8
      },
      {
        text: "台南維悅酒店",
        color: "none",
        link: "https://www.google.com/maps/search/?api=1&query=台南維悅酒店慶平路539號",
        left: 5, top: 91, width: 39, height: 6.5
      }
    ]
  }
];
