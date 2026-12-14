// Run with node examples/proposal.mjs to print a fictitious proposal as JSON.
console.log(
  JSON.stringify(
    {
      name: "Sacha Lorme",
      birth: "1912",
      place: "port",
      sources: [
        {
          id: "press",
          kind: "study",
          ref: "Monographie fictive, p. 12",
          origin: "study-12",
          supports: ["identity", "birth"],
        },
        {
          id: "post",
          kind: "social",
          ref: "Photo commentée, publication fictive",
          origin: "album-8",
          url: "https://example.org/post/8",
          captured: "2026-03-12",
          published: "2023-02",
          photo: {
            ref: "album-8/vue-3",
            caption: "Légende datée indiquant le nom et la naissance",
          },
          supports: ["identity", "birth"],
        },
      ],
    },
    null,
    2,
  ),
);
