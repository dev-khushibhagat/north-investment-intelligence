/* Entry point. */
$('#seg').innerHTML = CONFIG.research.segments
  .map((t, i) => `<label class="opt"><input type="radio" name="sg" value="${i}"><span>${t}</span></label>`)
  .join('');
const chk = () =>
  ($('#go1').disabled = !(
    $('#nm').value.trim() &&
    $('#ph').value.trim().length >= 6 &&
    $('input[name=sg]:checked')
  ));
$$('#s1 input').forEach((i) => i.addEventListener('input', chk));
$$('#s1 input[type=radio]').forEach((i) => i.addEventListener('change', chk));
if (location.hash == '#admin') admin();
else show(1);
