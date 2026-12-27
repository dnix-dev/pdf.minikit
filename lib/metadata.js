/** The details a reader's "Document properties" shows. All optional, and never kept in the browser. */

export const NO_DETAILS = { title: "", author: "", subject: "", keywords: "" };

/** The details a loaded pdf-lib document already has, or null if it has none. */
export function readDetails(doc) {
  const read = (getter) => {
    try {
      return doc[getter]()?.trim() ?? "";
    } catch {
      return ""; // A badly written entry is as good as none.
    }
  };
  const found = { title: read("getTitle"), author: read("getAuthor"), subject: read("getSubject"), keywords: read("getKeywords") };
  // Some PDF makers write this where no subject was given.
  if (/^\(?unspecified\)?$/i.test(found.subject)) found.subject = "";
  return Object.values(found).some(Boolean) ? found : null;
}

/** Writes the filled-in details into a pdf-lib document. A blank one is left out altogether. */
export function applyDetails(doc, details = NO_DETAILS) {
  // Left blank, or pdf-lib names itself as what made the file.
  doc.setProducer("");
  doc.setCreator("");
  const [title, author, subject, keywords] = ["title", "author", "subject", "keywords"].map((key) => details[key]?.trim());
  if (title) doc.setTitle(title, { showInWindowTitleBar: true });
  if (author) doc.setAuthor(author);
  if (subject) doc.setSubject(subject);
  if (keywords) doc.setKeywords([keywords]);
}
